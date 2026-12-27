-- Members can write to each other, and nobody has to put up with anybody.
--
-- 1. Insulting and sexual words are refused wherever other people read them.
-- 2. A member can block another one. From then on the two neither find nor
--    reach each other on BlueDeck.
-- 3. Conversations: an employer with the people who applied, a captain with
--    the crew on board, and somebody who was invited with whoever invited.
-- 4. A member can report a profile, a job post, a conversation or a person.
-- 5. The administrator decides about a report: nothing wrong, content taken
--    down or account suspended. The last two can be taken back.
-- 6. Deleting an account, the copy of one's own data and the nightly job
--    include all of this.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2026-12-31', true);

-- 1. Words that are refused -------------------------------------------------

-- Only words without a harmless meaning in the languages spoken on board:
-- somebody who is called Pornchai or Fuckar must be able to join, and "slut"
-- is Swedish for the end. Three of the words are harmless when they are
-- written like a name or a title: Ibne (a Turk writes İbne) and Kaltak are
-- names, and AMK follows a Finnish degree. In a text without a small letter,
-- which may be shouting, only a field for a name lets them pass. Everything
-- else is for the reports.
create function private.bluedeck_is_objectionable(
  p_text text,
  p_is_name boolean default false
)
returns boolean
language sql
immutable
set search_path to ''
as $function$
  select coalesce(
    lower(translate(
      regexp_replace(
        p_text,
        case
          when p_is_name or p_text ~ '[a-zçğıöşü]'
            then '\m(Ibne|IBNE|Kaltak|KALTAK|AMK)\M'
          else '\m(Ibne|Kaltak)\M'
        end,
        '',
        'g'
      ),
      'İIŞÇĞÜÖ' || chr(775), 'iişçğüö'
    )) ~ (
      '(^|[^a-zçğıöşü])('
      || 'orospu[a-zçğıöşü]*'
      || '|siktir[a-zçğıöşü]*|sike(yim|rim|cem|ceğim)|sikik(ler)?'
      || '|amc[ıi](k|klar|ğı|ğı?n)|amına ?ko[yd][a-zçğıöşü]*'
      || '|amina ?koy(ay)?[ıi]m|amk'
      || '|yarra(k|klar|ğı|ğım)|götveren[a-zçğıöşü]*'
      || '|pezeven[kg][a-zçğıöşü]*|puşt(lar|luk)?|gavat(lar|lık)?'
      || '|piç(i|in|ler|leri|lerin|sin)?|ibne(ler|leri|si|sin)?'
      || '|kahpe(ler|leri|lik)?|kalta(k|klar|ğı)|sürtü(k|kler|ğü)'
      || '|fahişe(ler|leri|lik)?'
      || '|porno(s|lar|graf[a-zçğıöşü]*|graph[a-z]*)?'
      || '|fuck(ed|er|ers|ing|in|off|you)?|motherfuck[a-z]*'
      || '|cunts?|bitch(es)?|whores?|nigg(er|ers|a|as)|faggots?'
      || '|blowjobs?|assholes?'
      || ')($|[^a-zçğıöşü])'
    ),
    false
  );
$function$;

-- For the server, which has to know before it creates an account.
create function public.bluedeck_is_name_refused(p_name text)
returns boolean
language sql
immutable
security definer
set search_path to ''
as $function$
  select private.bluedeck_is_objectionable(p_name, true);
$function$;

-- The columns to look at are the arguments of the trigger. Only a text that
-- changes is checked, so nobody is stopped by what was written before.
create function private.bluedeck_refuse_objectionable_text()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  changed jsonb := to_jsonb(new);
  earlier jsonb := case
    when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb
  end;
  field text;
begin
  foreach field in array tg_argv loop
    if changed -> field is distinct from earlier -> field
      and private.bluedeck_is_objectionable(
        changed ->> field, field in ('full_name', 'name')
      )
    then
      raise exception using
        errcode = 'BD010',
        message = 'Some words are not allowed on BlueDeck.';
    end if;
  end loop;
  return new;
end;
$function$;

create trigger job_posts_b_words
before insert or update on public.job_posts
for each row execute function private.bluedeck_refuse_objectionable_text(
  'title', 'position', 'location', 'summary', 'description',
  'responsibilities', 'requirements', 'benefits', 'yacht_brand'
);
create trigger job_applications_02_words
before insert or update on public.job_applications
for each row execute function private.bluedeck_refuse_objectionable_text(
  'cover_note'
);
create trigger crew_profile_30_words
before insert or update on public.crew_profiles
for each row execute function private.bluedeck_refuse_objectionable_text(
  'full_name', 'bio', 'location', 'position', 'current_position',
  'current_positions', 'seeking_positions', 'work_preferences',
  'personal_skills', 'personal_characteristics', 'notes'
);
create trigger crew_experiences_words
before insert or update on public.crew_experiences
for each row execute function private.bluedeck_refuse_objectionable_text(
  'yacht_name', 'position', 'location', 'description'
);
create trigger crew_references_words
before insert or update on public.crew_references
for each row execute function private.bluedeck_refuse_objectionable_text(
  'name', 'role', 'vessel', 'company', 'notes'
);
create trigger crew_documents_words
before insert or update on public.crew_documents
for each row execute function private.bluedeck_refuse_objectionable_text(
  'document_type', 'document_name', 'issuer'
);
create trigger crew_portfolio_photos_words
before insert or update on public.crew_portfolio_photos
for each row execute function private.bluedeck_refuse_objectionable_text(
  'title', 'location'
);
create trigger profiles_words
before insert or update on public.profiles
for each row execute function private.bluedeck_refuse_objectionable_text(
  'full_name'
);
create trigger yachts_words
before insert or update on public.yachts
for each row execute function private.bluedeck_refuse_objectionable_text(
  'name', 'model'
);

-- 2. Blocking ---------------------------------------------------------------

create table private.bluedeck_member_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_user_id uuid not null references auth.users (id) on delete cascade,
  blocked_user_id uuid not null references auth.users (id) on delete cascade,
  -- A job post does not name its employer. Somebody blocked there is kept
  -- apart from the same person blocked by name, or the block would give away
  -- who is behind the post.
  known_from text not null
    check (known_from = 'person' or known_from ~ '^job:[0-9a-f-]{36}$'),
  -- How the member knows the person, for the list of blocked people.
  known_as jsonb not null,
  created_at timestamptz not null default statement_timestamp(),
  unique (blocker_user_id, blocked_user_id, known_from),
  check (blocker_user_id <> blocked_user_id)
);
create index bluedeck_member_blocks_blocked_idx
  on private.bluedeck_member_blocks (blocked_user_id, blocker_user_id);

-- 3. Conversations ----------------------------------------------------------

create table private.bluedeck_conversations (
  id uuid primary key default gen_random_uuid(),
  started_by uuid references auth.users (id) on delete set null,
  -- What brought the two together, for the heading.
  job_post_id uuid references public.job_posts (id) on delete set null,
  yacht_id uuid references public.yachts (id) on delete set null,
  -- Empty until somebody has written; until then it is in nobody's list.
  last_message_id bigint,
  last_message_at timestamptz,
  created_at timestamptz not null default statement_timestamp()
);
create index bluedeck_conversations_started_by_idx
  on private.bluedeck_conversations (started_by, created_at);
create index bluedeck_conversations_job_post_idx
  on private.bluedeck_conversations (job_post_id);
create index bluedeck_conversations_yacht_idx
  on private.bluedeck_conversations (yacht_id);

-- One row for each of the two people. They share one conversation, however
-- many job posts or yachts connect them.
create table private.bluedeck_conversation_members (
  conversation_id uuid not null
    references private.bluedeck_conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  other_user_id uuid not null references auth.users (id) on delete cascade,
  last_read_message_id bigint not null default 0,
  -- Everything up to here was deleted by this person, for this person.
  cleared_message_id bigint not null default 0,
  primary key (conversation_id, user_id),
  unique (user_id, other_user_id),
  check (user_id <> other_user_id)
);
create index bluedeck_conversation_members_other_idx
  on private.bluedeck_conversation_members (other_user_id);

create table private.bluedeck_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null
    references private.bluedeck_conversations (id) on delete cascade,
  sender_user_id uuid not null references auth.users (id) on delete cascade,
  -- Chosen by the sender's device: a text that is sent again after a lost
  -- connection arrives only once.
  message_key uuid not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default statement_timestamp(),
  unique (conversation_id, sender_user_id, message_key)
);
create index bluedeck_messages_conversation_idx
  on private.bluedeck_messages (conversation_id, id desc);
create index bluedeck_messages_sender_idx
  on private.bluedeck_messages (sender_user_id, created_at desc);

-- What somebody opened a conversation from. With their next message it becomes
-- the heading for both; until then the other person hears nothing of it.
create table private.bluedeck_conversation_openings (
  conversation_id uuid not null,
  user_id uuid not null,
  job_post_id uuid references public.job_posts (id) on delete cascade,
  yacht_id uuid references public.yachts (id) on delete cascade,
  -- The newest message at that moment: once somebody writes in between, the
  -- two are talking about something else.
  after_message_id bigint not null,
  opened_at timestamptz not null default statement_timestamp(),
  primary key (conversation_id, user_id),
  foreign key (conversation_id, user_id)
    references private.bluedeck_conversation_members (conversation_id, user_id)
    on delete cascade
);
create index bluedeck_conversation_openings_job_post_idx
  on private.bluedeck_conversation_openings (job_post_id);
create index bluedeck_conversation_openings_yacht_idx
  on private.bluedeck_conversation_openings (yacht_id);

-- Who knows the employer behind a job post: the employer wrote to them about
-- it.
create table private.bluedeck_known_employers (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_post_id uuid not null references public.job_posts (id) on delete cascade,
  primary key (user_id, job_post_id)
);
create index bluedeck_known_employers_job_post_idx
  on private.bluedeck_known_employers (job_post_id);

create trigger bluedeck_messages_words
before insert on private.bluedeck_messages
for each row execute function private.bluedeck_refuse_objectionable_text(
  'body'
);

-- 4. Reports ----------------------------------------------------------------

create table private.bluedeck_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_user_id uuid references auth.users (id) on delete set null,
  reported_user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'crew', 'job', 'application', 'conversation', 'invitation', 'team',
    'captain', 'crew_member'
  )),
  subject_id uuid not null,
  reason text not null check (reason in (
    'spam', 'fraud', 'inappropriate', 'harassment', 'false_information',
    'other'
  )),
  note text not null default '' check (char_length(note) <= 1000),
  -- What it was about, as it looked at that moment.
  content jsonb not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  outcome text check (outcome in (
    'no_problem', 'content_removed', 'account_suspended'
  )),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text not null default ''
    check (char_length(decision_note) <= 500),
  -- Set when the measure was taken back.
  lifted_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  check (
    (status = 'open') = (outcome is null)
    and (status = 'open') = (decided_at is null)
    and (lifted_at is null or outcome in ('content_removed', 'account_suspended'))
  )
);
create index bluedeck_reports_status_idx
  on private.bluedeck_reports (status, created_at);
create index bluedeck_reports_reported_idx
  on private.bluedeck_reports (reported_user_id);
create index bluedeck_reports_reporter_idx
  on private.bluedeck_reports (reporter_user_id, created_at);

-- Profiles the administrator took out of Find Crew.
create table private.bluedeck_hidden_profiles (
  crew_profile_id uuid primary key
    references public.crew_profiles (id) on delete cascade,
  hidden_at timestamptz not null default statement_timestamp()
);

alter table private.bluedeck_member_blocks enable row level security;
alter table private.bluedeck_conversations enable row level security;
alter table private.bluedeck_conversation_members enable row level security;
alter table private.bluedeck_messages enable row level security;
alter table private.bluedeck_conversation_openings enable row level security;
alter table private.bluedeck_known_employers enable row level security;
alter table private.bluedeck_reports enable row level security;
alter table private.bluedeck_hidden_profiles enable row level security;
revoke all on table
  private.bluedeck_member_blocks,
  private.bluedeck_conversations,
  private.bluedeck_conversation_members,
  private.bluedeck_messages,
  private.bluedeck_conversation_openings,
  private.bluedeck_known_employers,
  private.bluedeck_reports,
  private.bluedeck_hidden_profiles
  from public, anon, authenticated, service_role;

-- Who is meant --------------------------------------------------------------

create function private.bluedeck_person_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(
    (
      select nullif(btrim(profile.full_name), '')
      from public.profiles as profile
      where profile.id = p_user_id
    ),
    (
      select nullif(btrim(profile.full_name), '')
      from public.crew_profiles as profile
      where profile.user_id = p_user_id
    ),
    (
      select nullif(btrim(account.raw_user_meta_data ->> 'full_name'), '')
      from auth.users as account
      where account.id = p_user_id
    ),
    ''
  );
$function$;

-- True when one of the two has blocked the other by name.
create function private.bluedeck_are_apart(p_user_id uuid, p_other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from private.bluedeck_member_blocks as block
    where block.known_from = 'person'
      and (block.blocker_user_id, block.blocked_user_id) in (
        (p_user_id, p_other_user_id), (p_other_user_id, p_user_id)
      )
  );
$function$;

-- True when a member does not get through to somebody: the two are apart, or
-- the other one blocked this member behind a job post. The member's own block
-- behind a job post does not count: a refusal would tell who the employer is.
create function private.bluedeck_is_out_of_reach(
  p_user_id uuid,
  p_other_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.bluedeck_are_apart(p_user_id, p_other_user_id)
    or exists (
      select 1
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = p_other_user_id
        and block.blocked_user_id = p_user_id
    );
$function$;

-- True when a block keeps a member from a job post. A block on an unnamed post
-- leaves out the posts whose employer the member knows: if these went as well,
-- the member would know who is behind the unnamed one.
create function private.bluedeck_is_behind_block(
  p_user_id uuid,
  p_job_post_id uuid,
  p_employer_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from private.bluedeck_member_blocks as block
    where (
        block.blocker_user_id = p_employer_user_id
        and block.blocked_user_id = p_user_id
      )
      or (
        block.blocker_user_id = p_user_id
        and block.blocked_user_id = p_employer_user_id
        and (
          block.known_from in ('person', 'job:' || p_job_post_id::text)
          or not exists (
            select 1
            from private.bluedeck_known_employers as known
            where known.user_id = p_user_id
              and known.job_post_id = p_job_post_id
          )
        )
      )
  );
$function$;

-- The person behind something a member has in front of them, or nobody when
-- the member may not see it. A page never learns the number of an account; it
-- names what it shows:
--   crew         a Crew ID
--   job          a job post
--   application  an application at an own job post; p_member_id names one of
--                several people who applied together
--   conversation an own conversation
--   invitation   the code of an invitation this member received
--   team         an own team link or request
--   captain      a yacht this member works on
--   crew_member  a place on an own yacht. Not one that was only offered: with
--                an invitation anybody could be written to
create function private.bluedeck_person_behind(
  p_viewer_user_id uuid,
  p_kind text,
  p_subject_id text,
  p_member_id uuid
)
returns table (
  person_id uuid,
  subject_id uuid,
  job_post_id uuid,
  yacht_id uuid,
  known_from text,
  known_as jsonb
)
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  subject uuid;
begin
  if p_kind = 'crew' then
    return query
    select
      profile.user_id,
      profile.id,
      null::uuid,
      null::uuid,
      'person'::text,
      jsonb_build_object(
        'kind', 'crew',
        'crewId', profile.public_crew_id,
        'position', case
          when private.bluedeck_crew_availability_status(profile.notes) <>
            'Not available'
          then coalesce(
            nullif(btrim(profile.current_positions[1]), ''),
            nullif(btrim(profile.current_position), '')
          )
        end
      )
    from public.crew_profiles as profile
    where upper(btrim(profile.public_crew_id)) = upper(btrim(p_subject_id))
      and profile.user_id is not null;
    return;
  end if;

  subject := p_subject_id::uuid;
  case p_kind
    when 'job' then
      return query
      select
        post.created_by,
        post.id,
        post.id,
        null::uuid,
        case
          when known.user_id is null then 'job:' || post.id::text
          else 'person'
        end,
        case
          when known.user_id is null then jsonb_build_object(
            'kind', 'job',
            'title', coalesce(nullif(btrim(post.position), ''), post.title),
            'number', post.listing_number
          )
          else jsonb_build_object(
            'kind', 'person',
            'name', private.bluedeck_person_name(post.created_by)
          )
        end
      from public.job_posts as post
      left join private.bluedeck_known_employers as known
        on known.job_post_id = post.id
       and known.user_id = p_viewer_user_id
      where post.id = subject
        and (
          exists (
            select 1
            from public.bluedeck_current_public_job_post_ids(array[post.id])
          )
          or exists (
            select 1
            from public.job_applications as application
            where application.job_post_id = post.id
              and application.applicant_user_id = p_viewer_user_id
          )
          or exists (
            select 1
            from public.job_application_team_members as partner
            where partner.job_post_id = post.id
              and partner.member_user_id = p_viewer_user_id
          )
        );
    when 'application' then
      return query
      select
        account.id,
        application.id,
        application.job_post_id,
        null::uuid,
        'person'::text,
        jsonb_build_object(
          'kind', 'person',
          'name', private.bluedeck_person_name(account.id)
        )
      from public.job_applications as application
      left join public.job_application_team_members as partner
        on partner.application_id = application.id
       and partner.id = p_member_id
      inner join auth.users as account
        on account.id = case
          when p_member_id is null then application.applicant_user_id
          else partner.member_user_id
        end
      where application.id = subject
        and application.status <> 'withdrawn'
        and public.bluedeck_can_manage_job(
          p_viewer_user_id, application.job_post_id
        );
    when 'conversation' then
      return query
      select
        membership.other_user_id,
        conversation.id,
        conversation.job_post_id,
        conversation.yacht_id,
        'person'::text,
        jsonb_build_object(
          'kind', 'person',
          'name', private.bluedeck_person_name(membership.other_user_id)
        )
      from private.bluedeck_conversation_members as membership
      inner join private.bluedeck_conversations as conversation
        on conversation.id = membership.conversation_id
      where membership.conversation_id = subject
        and membership.user_id = p_viewer_user_id;
    when 'invitation' then
      return query
      select
        invitation.invited_by,
        invitation.id,
        null::uuid,
        invitation.yacht_id,
        'person'::text,
        jsonb_build_object(
          'kind', 'person',
          'name', private.bluedeck_person_name(invitation.invited_by)
        )
      from public.crew_invitations as invitation
      left join public.crew_profiles as profile
        on profile.id = invitation.crew_profile_id
      left join private.crew_invitation_targets as target
        on target.invitation_id = invitation.id
      where invitation.token = subject::text
        and invitation.invited_by is not null
        and p_viewer_user_id in (profile.user_id, target.target_user_id)
        and (
          invitation.status = 'accepted'
          or (
            invitation.status = 'pending'
            and invitation.expires_at > statement_timestamp()
          )
        );
    when 'team' then
      -- Whoever sent the request knows the Crew ID and nothing else.
      return query
      select
        partner.user_id,
        link.id,
        null::uuid,
        null::uuid,
        'person'::text,
        case
          when link.status = 'accepted'
            or link.recipient_user_id = p_viewer_user_id
          then jsonb_build_object(
            'kind', 'person',
            'name', private.bluedeck_person_name(partner.user_id)
          )
          else jsonb_build_object(
            'kind', 'crew', 'crewId', partner.public_crew_id
          )
        end
      from public.crew_team_relationships as link
      inner join public.crew_profiles as partner
        on partner.user_id = case
          when link.requester_user_id = p_viewer_user_id
            then link.recipient_user_id
          else link.requester_user_id
        end
      where link.id = subject
        and p_viewer_user_id in (
          link.requester_user_id, link.recipient_user_id
        );
    when 'captain' then
      return query
      select
        yacht.owner_id,
        yacht.id,
        null::uuid,
        yacht.id,
        'person'::text,
        jsonb_build_object(
          'kind', 'person',
          'name', private.bluedeck_person_name(yacht.owner_id)
        )
      from public.yachts as yacht
      where yacht.id = subject
        and yacht.owner_id is not null
        and exists (
          select 1
          from public.yacht_crew_memberships as membership
          inner join public.crew_profiles as profile
            on profile.id = membership.crew_profile_id
          where membership.yacht_id = yacht.id
            and membership.status = 'active'
            and profile.user_id = p_viewer_user_id
        );
    when 'crew_member' then
      return query
      select
        profile.user_id,
        membership.id,
        null::uuid,
        yacht.id,
        'person'::text,
        jsonb_build_object(
          'kind', 'person',
          'name', private.bluedeck_person_name(profile.user_id)
        )
      from public.yacht_crew_memberships as membership
      inner join public.yachts as yacht
        on yacht.id = membership.yacht_id
       and yacht.owner_id = p_viewer_user_id
      inner join public.crew_profiles as profile
        on profile.id = membership.crew_profile_id
      where membership.id = subject
        and membership.status = 'active'
        and profile.user_id is not null;
    else
      raise exception using
        errcode = '22023',
        message = 'This cannot be blocked, reported or written to.';
  end case;
end;
$function$;

-- Blocking and its effects --------------------------------------------------

-- What two people do with each other waits for the same lock, the one of a team
-- request: a block, an application, an invitation, a message. So a block at the
-- same moment either comes first or finds the other thing.
create function public.bluedeck_block_member(
  p_user_id uuid,
  p_kind text,
  p_subject_id text,
  p_member_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  person record;
  by_name boolean;
  waiting record;
  new_block_id uuid;
begin
  select behind.*
  into person
  from private.bluedeck_person_behind(
    p_user_id, p_kind, p_subject_id, p_member_id
  ) as behind;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if person.person_id = p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'yourself');
  end if;
  if (
    select count(*)
    from private.bluedeck_member_blocks as block
    where block.blocker_user_id = p_user_id
  ) >= 1000 then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;

  perform private.bluedeck_lock_team_couple_pair(p_user_id, person.person_id);
  insert into private.bluedeck_member_blocks as block (
    blocker_user_id, blocked_user_id, known_from, known_as
  )
  values (p_user_id, person.person_id, person.known_from, person.known_as)
  on conflict (blocker_user_id, blocked_user_id, known_from) do update
    set known_as = excluded.known_as
  returning block.id into new_block_id;

  -- Whatever waits between the two ends here. After a block on a job post only
  -- what has to do with job posts: anything else would show who is behind it.
  by_name := person.known_from = 'person';

  -- Own invitations are taken back, received ones declined.
  for waiting in
    select
      invitation.id,
      invitation.yacht_id,
      invitation.crew_profile_id,
      invitation.invited_by = p_user_id as own
    from public.crew_invitations as invitation
    left join public.crew_profiles as profile
      on profile.id = invitation.crew_profile_id
    left join private.crew_invitation_targets as target
      on target.invitation_id = invitation.id
    where by_name
      and invitation.status = 'pending'
      and invitation.expires_at > statement_timestamp()
      and (
        (
          invitation.invited_by = p_user_id
          and person.person_id in (profile.user_id, target.target_user_id)
        )
        or (
          invitation.invited_by = person.person_id
          and p_user_id in (profile.user_id, target.target_user_id)
        )
      )
    order by invitation.id
    for update of invitation
  loop
    update public.crew_invitations as invitation
    set status = case when waiting.own then 'revoked' else 'declined' end,
        revoked_by = case when waiting.own then p_user_id end
    where invitation.id = waiting.id;
    perform private.bluedeck_release_invited_membership(
      waiting.yacht_id, waiting.crew_profile_id
    );
  end loop;

  delete from public.crew_team_relationships as link
  where by_name
    and (link.requester_user_id, link.recipient_user_id) in (
      (p_user_id, person.person_id), (person.person_id, p_user_id)
    );

  delete from public.saved_crew_profiles as saved
  using public.crew_profiles as profile
  where profile.id = saved.crew_profile_id
    and (
      (
        by_name
        and saved.user_id = p_user_id
        and profile.user_id = person.person_id
      )
      or (saved.user_id = person.person_id and profile.user_id = p_user_id)
    );
  delete from public.saved_job_posts as saved
  using public.job_posts as post
  where post.id = saved.job_post_id
    and (
      (
        saved.user_id = p_user_id
        and post.created_by = person.person_id
        and private.bluedeck_is_behind_block(
          p_user_id, post.id, post.created_by
        )
      )
      or (saved.user_id = person.person_id and post.created_by = p_user_id)
    );

  -- An application by this member, alone or together with others, is withdrawn,
  -- also one that was turned down: the employer no longer sees the CV. One at
  -- an own job post is turned down. Somebody who was hired stays hired.
  for waiting in
    select
      application.id,
      application.applicant_user_id,
      applicant.user_id = p_user_id as own
    from (
      select sent.id as application_id, sent.applicant_user_id as user_id
      from public.job_applications as sent
      where sent.applicant_user_id in (p_user_id, person.person_id)
      union
      select partner.application_id, partner.member_user_id
      from public.job_application_team_members as partner
      where partner.member_user_id in (p_user_id, person.person_id)
    ) as applicant
    inner join public.job_applications as application
      on application.id = applicant.application_id
    inner join public.job_posts as post
      on post.id = application.job_post_id
    where (
        applicant.user_id = p_user_id
        and post.created_by = person.person_id
        and application.status in (
          'submitted', 'reviewing', 'shortlisted', 'rejected'
        )
        and private.bluedeck_is_behind_block(
          p_user_id, post.id, post.created_by
        )
      )
      or (
        by_name
        and applicant.user_id = person.person_id
        and application.status in ('submitted', 'reviewing', 'shortlisted')
        and public.bluedeck_can_manage_job(p_user_id, post.id)
      )
    order by application.id
    for update of application
  loop
    update public.job_applications as application
    set status = case when waiting.own then 'withdrawn' else 'rejected' end,
        -- Only the one who sent it can withdraw it.
        updated_by = case
          when waiting.own then waiting.applicant_user_id else p_user_id
        end
    where application.id = waiting.id;
  end loop;

  return jsonb_build_object('ok', true, 'blockId', new_block_id);
end;
$function$;

create function public.bluedeck_unblock_member(
  p_user_id uuid,
  p_block_id uuid
)
returns boolean
language sql
security definer
set search_path to ''
as $function$
  with removed as (
    delete from private.bluedeck_member_blocks as block
    where block.id = p_block_id
      and block.blocker_user_id = p_user_id
    returning 1
  )
  select exists (select 1 from removed);
$function$;

create function public.bluedeck_list_blocks(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', block.id,
        'knownAs', block.known_as,
        'since', block.created_at
      )
      order by block.created_at desc, block.id
    ),
    '[]'::jsonb
  )
  from private.bluedeck_member_blocks as block
  where block.blocker_user_id = p_user_id;
$function$;

-- The own block on the person behind something, if there is one. For a person
-- known by name it stays silent about a block made on an unnamed job post.
create function public.bluedeck_find_block(
  p_user_id uuid,
  p_kind text,
  p_subject_id text,
  p_member_id uuid default null
)
returns uuid
language sql
stable
security definer
set search_path to ''
as $function$
  select block.id
  from private.bluedeck_person_behind(
    p_user_id, p_kind, p_subject_id, p_member_id
  ) as behind
  inner join private.bluedeck_member_blocks as block
    on block.blocker_user_id = p_user_id
   and block.blocked_user_id = behind.person_id
   and (
     block.known_from = behind.known_from
     -- Made on this post before the employer was known.
     or (
       p_kind = 'job'
       and block.known_from = 'job:' || behind.job_post_id::text
     )
   )
  order by block.known_from = 'person' desc
  limit 1;
$function$;

create function public.bluedeck_member_is_out_of_reach(
  p_user_id uuid,
  p_other_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select private.bluedeck_is_out_of_reach(p_user_id, p_other_user_id);
$function$;

-- Whose profile and whose job posts a member does not meet in the lists. The
-- profile of an employer who was only blocked on a job post stays visible, and
-- so do the posts whose employer the member knows: their absence would tell who
-- the employer is.
create function public.bluedeck_people_to_hide(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'crew', coalesce(
      jsonb_agg(distinct person.id) filter (where person.by_name),
      '[]'::jsonb
    ),
    'employers', coalesce(jsonb_agg(distinct person.id), '[]'::jsonb),
    'exceptJobs', (
      select coalesce(jsonb_agg(post.id), '[]'::jsonb)
      from private.bluedeck_known_employers as known
      inner join public.job_posts as post on post.id = known.job_post_id
      where known.user_id = p_user_id
        and not private.bluedeck_is_behind_block(
          p_user_id, post.id, post.created_by
        )
    )
  )
  from (
    select
      block.blocked_user_id as id,
      block.known_from = 'person' as by_name
    from private.bluedeck_member_blocks as block
    where block.blocker_user_id = p_user_id
    union all
    select block.blocker_user_id, true
    from private.bluedeck_member_blocks as block
    where block.blocked_user_id = p_user_id
  ) as person;
$function$;

create or replace function public.bluedeck_can_apply_to_job(
  p_actor_user_id uuid,
  p_job_post_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
  select
    exists (
      select 1
      from public.marketplace_entitlements as entitlement
      inner join auth.users as account
        on account.id = entitlement.user_id
      where entitlement.user_id = p_actor_user_id
        and entitlement.account_role in ('crew', 'captain')
        and account.email_confirmed_at is not null
        and account.deleted_at is null
        and (
          account.banned_until is null
          or account.banned_until <= statement_timestamp()
        )
    )
    and exists (
      select 1
      from public.job_posts as post
      where post.id = p_job_post_id
        and post.status = 'published'
        and post.closes_at is not null
        and post.closes_at > statement_timestamp()
        and post.created_by <> p_actor_user_id
        and private.bluedeck_has_job_publisher_authority(post.created_by)
        and not private.bluedeck_is_behind_block(
          p_actor_user_id, post.id, post.created_by
        )
    );
$function$;

-- Whether they may apply was asked before; here once more with the lock, for
-- everybody in the application.
create function private.bluedeck_guard_application_blocks()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  employer uuid;
begin
  select post.created_by
  into employer
  from public.job_posts as post
  where post.id = new.job_post_id;
  perform private.bluedeck_lock_team_couple_pair(new.member_user_id, employer);
  if private.bluedeck_is_behind_block(
    new.member_user_id, new.job_post_id, employer
  ) then
    raise exception using
      errcode = '42501',
      message = 'This role is not accepting an application from this account.';
  end if;
  return new;
end;
$function$;

create trigger job_application_team_members_03_blocked_people
before insert on public.job_application_team_members
for each row execute function private.bluedeck_guard_application_blocks();

-- Nobody is invited across a block, whichever way the invitation is made.
-- BD002 tells a member about the own block; the other person's stays secret.
create function private.bluedeck_refuse_blocked_pair(
  p_actor_user_id uuid,
  p_other_user_id uuid
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  -- A captain can put the own profile on board.
  if p_actor_user_id = p_other_user_id then
    return;
  end if;
  perform private.bluedeck_lock_team_couple_pair(
    p_actor_user_id, p_other_user_id
  );
  if exists (
    select 1
    from private.bluedeck_member_blocks as block
    where block.blocker_user_id = p_actor_user_id
      and block.blocked_user_id = p_other_user_id
      and block.known_from = 'person'
  ) then
    raise exception using
      errcode = 'BD002',
      message = 'You blocked this person.';
  end if;
  if private.bluedeck_is_out_of_reach(p_actor_user_id, p_other_user_id) then
    raise exception using
      errcode = '22023',
      message = 'This person cannot be invited.';
  end if;
end;
$function$;

create function private.bluedeck_guard_invitation_blocks()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.bluedeck_refuse_blocked_pair(new.invited_by, person.id)
  from (
    select profile.user_id as id
    from public.crew_profiles as profile
    where profile.id = new.crew_profile_id
      and profile.user_id is not null
    union
    select account.id
    from auth.users as account
    where new.identity_mode = 'email'
      and lower(btrim(account.email)) = lower(btrim(new.invited_email))
  ) as person;
  return new;
end;
$function$;

-- After the trigger that fills in who invites.
create trigger crew_invitation_z_blocked_people
before insert on public.crew_invitations
for each row execute function private.bluedeck_guard_invitation_blocks();

create function private.bluedeck_guard_team_blocks()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.bluedeck_refuse_blocked_pair(
    new.requester_user_id, new.recipient_user_id
  );
  return new;
end;
$function$;

create trigger crew_team_relationships_blocked_people
before insert on public.crew_team_relationships
for each row execute function private.bluedeck_guard_team_blocks();

-- Writing to each other -----------------------------------------------------

-- 'open', 'blocked' by the member, or 'unavailable': blocked by the other
-- person, or the account is gone or suspended. Which of these is not told.
create function private.bluedeck_conversation_state(
  p_user_id uuid,
  p_other_user_id uuid
)
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select case
    when exists (
      select 1
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = p_user_id
        and block.blocked_user_id = p_other_user_id
        and block.known_from = 'person'
    ) then 'blocked'
    when private.bluedeck_are_apart(p_user_id, p_other_user_id)
      or not public.bluedeck_account_is_ready(p_other_user_id)
      then 'unavailable'
    else 'open'
  end;
$function$;

-- What this member opened the conversation from, until somebody writes.
create function private.bluedeck_current_opening(
  p_user_id uuid,
  p_conversation_id uuid
)
returns setof private.bluedeck_conversation_openings
language sql
stable
security definer
set search_path to ''
rows 1
as $function$
  select opening.*
  from private.bluedeck_conversation_openings as opening
  inner join private.bluedeck_conversations as conversation
    on conversation.id = opening.conversation_id
  where opening.conversation_id = p_conversation_id
    and opening.user_id = p_user_id
    and opening.after_message_id = coalesce(conversation.last_message_id, 0);
$function$;

create function public.bluedeck_open_conversation(
  p_user_id uuid,
  p_kind text,
  p_subject_id text,
  p_member_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  person record;
  found_id uuid;
  state text;
begin
  -- Nobody is written to out of the blue: not from Find Crew and not from a
  -- job post, whose employer is not named.
  if p_kind is null
    or p_kind not in ('application', 'invitation', 'captain', 'crew_member')
  then
    raise exception using
      errcode = '22023',
      message = 'A conversation cannot start here.';
  end if;

  select behind.*
  into person
  from private.bluedeck_person_behind(
    p_user_id, p_kind, p_subject_id, p_member_id
  ) as behind;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if person.person_id = p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'yourself');
  end if;

  perform private.bluedeck_lock_team_couple_pair(p_user_id, person.person_id);
  select membership.conversation_id
  into found_id
  from private.bluedeck_conversation_members as membership
  where membership.user_id = p_user_id
    and membership.other_user_id = person.person_id;
  if not found then
    state := private.bluedeck_conversation_state(p_user_id, person.person_id);
    if state = 'open'
      and private.bluedeck_is_out_of_reach(p_user_id, person.person_id)
    then
      state := 'unavailable';
    end if;
    if state <> 'open' then
      return jsonb_build_object('ok', false, 'reason', state);
    end if;
    if (
      select count(*)
      from private.bluedeck_conversations as conversation
      where conversation.started_by = p_user_id
        and conversation.created_at > statement_timestamp() - interval '1 day'
    ) >= 50 then
      return jsonb_build_object('ok', false, 'reason', 'too_many');
    end if;

    insert into private.bluedeck_conversations as conversation (started_by)
    values (p_user_id)
    returning conversation.id into found_id;
    insert into private.bluedeck_conversation_members (
      conversation_id, user_id, other_user_id
    )
    values
      (found_id, p_user_id, person.person_id),
      (found_id, person.person_id, p_user_id);
  end if;

  insert into private.bluedeck_conversation_openings as opening (
    conversation_id, user_id, job_post_id, yacht_id, after_message_id
  )
  select
    conversation.id,
    p_user_id,
    person.job_post_id,
    person.yacht_id,
    coalesce(conversation.last_message_id, 0)
  from private.bluedeck_conversations as conversation
  where conversation.id = found_id
  on conflict (conversation_id, user_id) do update
    set job_post_id = excluded.job_post_id,
        yacht_id = excluded.yacht_id,
        after_message_id = excluded.after_message_id,
        opened_at = excluded.opened_at;
  return jsonb_build_object('ok', true, 'conversationId', found_id);
end;
$function$;

create function public.bluedeck_send_message(
  p_user_id uuid,
  p_conversation_id uuid,
  p_body text,
  p_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  message_text text := btrim(
    regexp_replace(coalesce(p_body, ''), E'\r\n?', E'\n', 'g'), E' \n\t'
  );
  other_person uuid;
  about record;
  opened record;
  state text;
  sent record;
begin
  if p_key is null or char_length(message_text) not between 1 and 2000 then
    raise exception using
      errcode = '22023',
      message = 'A message has between 1 and 2000 characters.';
  end if;

  select membership.other_user_id
  into other_person
  from private.bluedeck_conversation_members as membership
  where membership.conversation_id = p_conversation_id
    and membership.user_id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  perform private.bluedeck_lock_team_couple_pair(p_user_id, other_person);
  -- The two people first and then the conversation, as when an account is
  -- deleted: otherwise the one could wait for the other for ever.
  perform 1
  from auth.users as account
  where account.id in (p_user_id, other_person)
  order by account.id
  for key share;
  select conversation.job_post_id, conversation.yacht_id
  into about
  from private.bluedeck_conversations as conversation
  where conversation.id = p_conversation_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select message.id, message.body, message.created_at
  into sent
  from private.bluedeck_messages as message
  where message.conversation_id = p_conversation_id
    and message.sender_user_id = p_user_id
    and message.message_key = p_key;
  if not found then
    state := private.bluedeck_conversation_state(p_user_id, other_person);
    if state <> 'open' then
      return jsonb_build_object('ok', false, 'reason', state);
    end if;
    if (
      select count(*)
      from private.bluedeck_messages as message
      where message.sender_user_id = p_user_id
        and message.created_at > statement_timestamp() - interval '1 minute'
    ) >= 20
    or (
      select count(*)
      from private.bluedeck_messages as message
      where message.sender_user_id = p_user_id
        and message.created_at > statement_timestamp() - interval '1 day'
    ) >= 500
    then
      return jsonb_build_object('ok', false, 'reason', 'too_many');
    end if;

    insert into private.bluedeck_messages as message (
      conversation_id, sender_user_id, message_key, body
    )
    values (p_conversation_id, p_user_id, p_key, message_text)
    returning message.id, message.body, message.created_at into sent;

    -- The heading for both is what the sender opened the conversation from.
    select opening.job_post_id, opening.yacht_id
    into opened
    from private.bluedeck_current_opening(p_user_id, p_conversation_id)
      as opening;
    if found then
      about := opened;
    end if;
    delete from private.bluedeck_conversation_openings as opening
    where opening.conversation_id = p_conversation_id
      and opening.user_id = p_user_id;
    update private.bluedeck_conversations as conversation
    set last_message_id = sent.id,
        last_message_at = sent.created_at,
        job_post_id = about.job_post_id,
        yacht_id = about.yacht_id
    where conversation.id = p_conversation_id;
    -- An employer who writes about a job post is no longer unnamed there.
    insert into private.bluedeck_known_employers (user_id, job_post_id)
    select other_person, post.id
    from public.job_posts as post
    where post.id = about.job_post_id
      and post.created_by = p_user_id
    on conflict (user_id, job_post_id) do nothing;
  end if;

  return jsonb_build_object('ok', true, 'message', jsonb_build_object(
    'id', sent.id, 'mine', true, 'text', sent.body, 'at', sent.created_at
  ));
end;
$function$;

-- What two people write about: a job post or a yacht.
create function private.bluedeck_conversation_occasion(
  p_viewer_user_id uuid,
  p_other_user_id uuid,
  p_job_post_id uuid,
  p_yacht_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(
    (
      select jsonb_build_object(
        'kind', 'job',
        'id', post.id,
        'title', coalesce(nullif(btrim(post.position), ''), post.title),
        'number', post.listing_number,
        -- Only the employer opens the application from here.
        'applicationId', (
          select application.id
          from public.job_applications as application
          where post.created_by = p_viewer_user_id
            and application.job_post_id = post.id
            and application.status <> 'withdrawn'
            and (
              application.applicant_user_id = p_other_user_id
              or exists (
                select 1
                from public.job_application_team_members as partner
                where partner.application_id = application.id
                  and partner.member_user_id = p_other_user_id
              )
            )
          order by application.submitted_at desc
          limit 1
        )
      )
      from public.job_posts as post
      where post.id = p_job_post_id
    ),
    (
      select jsonb_build_object(
        'kind', 'yacht',
        'id', yacht.id,
        'name', yacht.name,
        'own', yacht.owner_id = p_viewer_user_id
      )
      from public.yachts as yacht
      where yacht.id = p_yacht_id
    )
  );
$function$;

create function public.bluedeck_list_conversations(
  p_user_id uuid,
  p_limit integer default 30
)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', entry.id,
      'name', private.bluedeck_person_name(entry.other_user_id),
      'about', private.bluedeck_conversation_occasion(
        p_user_id, entry.other_user_id, entry.job_post_id, entry.yacht_id
      ),
      'text', left(last_message.body, 200),
      'mine', last_message.sender_user_id = p_user_id,
      'at', entry.last_message_at,
      'unread', (
        select count(*)
        from (
          select 1
          from private.bluedeck_messages as message
          where message.conversation_id = entry.id
            and message.id > greatest(
              entry.last_read_message_id, entry.cleared_message_id
            )
            and message.sender_user_id <> p_user_id
          limit 100
        ) as new_message
      )
    )
    order by entry.last_message_at desc, entry.id desc
  ), '[]'::jsonb)
  from (
    select
      conversation.id,
      conversation.job_post_id,
      conversation.yacht_id,
      conversation.last_message_id,
      conversation.last_message_at,
      membership.other_user_id,
      membership.last_read_message_id,
      membership.cleared_message_id
    from private.bluedeck_conversation_members as membership
    inner join private.bluedeck_conversations as conversation
      on conversation.id = membership.conversation_id
    where membership.user_id = p_user_id
      and conversation.last_message_id > membership.cleared_message_id
    order by conversation.last_message_at desc, conversation.id desc
    limit least(greatest(coalesce(p_limit, 30), 1), 500)
  ) as entry
  inner join private.bluedeck_messages as last_message
    on last_message.id = entry.last_message_id;
$function$;

-- One conversation with its newest messages, or the ones before a message.
create function public.bluedeck_read_conversation(
  p_user_id uuid,
  p_conversation_id uuid,
  p_before_id bigint default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  page_size integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  entry record;
  messages jsonb;
  has_more boolean;
begin
  select
    case
      when opening.user_id is null then conversation.job_post_id
      else opening.job_post_id
    end as job_post_id,
    case
      when opening.user_id is null then conversation.yacht_id
      else opening.yacht_id
    end as yacht_id,
    membership.other_user_id,
    membership.cleared_message_id
  into entry
  from private.bluedeck_conversation_members as membership
  inner join private.bluedeck_conversations as conversation
    on conversation.id = membership.conversation_id
  left join private.bluedeck_current_opening(p_user_id, p_conversation_id)
    as opening
    on opening.conversation_id = membership.conversation_id
  where membership.conversation_id = p_conversation_id
    and membership.user_id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', page.id,
          'mine', page.sender_user_id = p_user_id,
          'text', page.body,
          'at', page.created_at,
          -- By this the sender's device knows that the message arrived.
          'key', case
            when page.sender_user_id = p_user_id then page.message_key
          end
        )
        order by page.id
      ) filter (where page.place <= page_size),
      '[]'::jsonb
    ),
    count(*) > page_size
  into messages, has_more
  from (
    select
      message.id,
      message.sender_user_id,
      message.message_key,
      message.body,
      message.created_at,
      row_number() over (order by message.id desc) as place
    from private.bluedeck_messages as message
    where message.conversation_id = p_conversation_id
      and message.id > entry.cleared_message_id
      and (p_before_id is null or message.id < p_before_id)
    order by message.id desc
    limit page_size + 1
  ) as page;

  return jsonb_build_object(
    'ok', true,
    'name', private.bluedeck_person_name(entry.other_user_id),
    'about', private.bluedeck_conversation_occasion(
      p_user_id, entry.other_user_id, entry.job_post_id, entry.yacht_id
    ),
    'state', private.bluedeck_conversation_state(
      p_user_id, entry.other_user_id
    ),
    'blockId', (
      select block.id
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = p_user_id
        and block.blocked_user_id = entry.other_user_id
        and block.known_from = 'person'
    ),
    'messages', messages,
    'more', has_more
  );
end;
$function$;

create function public.bluedeck_mark_conversation_read(
  p_user_id uuid,
  p_conversation_id uuid,
  p_message_id bigint
)
returns void
language sql
security definer
set search_path to ''
as $function$
  update private.bluedeck_conversation_members as membership
  set last_read_message_id = least(p_message_id, conversation.last_message_id)
  from private.bluedeck_conversations as conversation
  where conversation.id = membership.conversation_id
    and membership.conversation_id = p_conversation_id
    and membership.user_id = p_user_id
    and membership.last_read_message_id <
      least(p_message_id, conversation.last_message_id);
$function$;

-- Deletes a conversation for one of the two; for good once both did.
create function public.bluedeck_clear_conversation(
  p_user_id uuid,
  p_conversation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  newest_message_id bigint;
begin
  select coalesce(conversation.last_message_id, 0)
  into newest_message_id
  from private.bluedeck_conversations as conversation
  where conversation.id = p_conversation_id
    and exists (
      select 1
      from private.bluedeck_conversation_members as membership
      where membership.conversation_id = conversation.id
        and membership.user_id = p_user_id
    )
  for update;
  if not found then
    return false;
  end if;

  update private.bluedeck_conversation_members as membership
  set cleared_message_id = newest_message_id,
      last_read_message_id = newest_message_id
  where membership.conversation_id = p_conversation_id
    and membership.user_id = p_user_id;
  delete from private.bluedeck_conversations as conversation
  where conversation.id = p_conversation_id
    and not exists (
      select 1
      from private.bluedeck_conversation_members as membership
      where membership.conversation_id = conversation.id
        and membership.cleared_message_id < newest_message_id
    );
  return true;
end;
$function$;

create function public.bluedeck_count_unread_conversations(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path to ''
as $function$
  select count(*)::integer
  from private.bluedeck_conversation_members as membership
  inner join private.bluedeck_conversations as conversation
    on conversation.id = membership.conversation_id
  where membership.user_id = p_user_id
    and conversation.last_message_id > membership.last_read_message_id
    and exists (
      select 1
      from private.bluedeck_messages as message
      where message.conversation_id = membership.conversation_id
        and message.id > membership.last_read_message_id
        and message.sender_user_id <> p_user_id
    );
$function$;

-- Reporting -----------------------------------------------------------------

create function private.bluedeck_reported_content(
  p_kind text,
  p_subject_id uuid,
  p_reported_user_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(case p_kind
    when 'crew' then (
      select jsonb_build_object(
        'crewId', profile.public_crew_id,
        'position', coalesce(
          nullif(btrim(profile.current_positions[1]), ''),
          nullif(btrim(profile.current_position), '')
        ),
        'location', profile.location,
        'text', profile.bio
      )
      from public.crew_profiles as profile
      where profile.id = p_subject_id
    )
    when 'job' then (
      select jsonb_build_object(
        'title', post.title,
        'number', post.listing_number,
        'position', post.position,
        'location', post.location,
        'text', concat_ws(
          E'\n\n',
          -- Newer posts have the beginning of the description as summary.
          case
            when not starts_with(
              btrim(coalesce(post.description, '')),
              post.summary
            )
            then post.summary
          end,
          nullif(post.description, ''),
          nullif(array_to_string(post.responsibilities, E'\n'), ''),
          nullif(array_to_string(post.requirements, E'\n'), ''),
          nullif(array_to_string(post.benefits, E'\n'), '')
        )
      )
      from public.job_posts as post
      where post.id = p_subject_id
    )
    when 'application' then (
      select jsonb_build_object(
        'title', post.title,
        'number', post.listing_number,
        'text', application.cover_note
      )
      from public.job_applications as application
      inner join public.job_posts as post
        on post.id = application.job_post_id
      where application.id = p_subject_id
    )
    when 'conversation' then (
      select jsonb_build_object('messages', coalesce(
        jsonb_agg(
          jsonb_build_object(
            'from', case
              when latest.sender_user_id = p_reported_user_id then 'reported'
              else 'reporter'
            end,
            'text', latest.body,
            'at', latest.created_at
          )
          order by latest.id
        ),
        '[]'::jsonb
      ))
      from (
        select
          message.id,
          message.sender_user_id,
          message.body,
          message.created_at
        from private.bluedeck_messages as message
        where message.conversation_id = p_subject_id
        order by message.id desc
        limit 30
      ) as latest
    )
    when 'invitation' then (
      select jsonb_build_object(
        'yacht', yacht.name, 'position', invitation.position
      )
      from public.crew_invitations as invitation
      inner join public.yachts as yacht on yacht.id = invitation.yacht_id
      where invitation.id = p_subject_id
    )
    when 'captain' then (
      select jsonb_build_object('yacht', yacht.name)
      from public.yachts as yacht
      where yacht.id = p_subject_id
    )
    when 'crew_member' then (
      select jsonb_build_object(
        'yacht', yacht.name, 'position', membership.position
      )
      from public.yacht_crew_memberships as membership
      inner join public.yachts as yacht on yacht.id = membership.yacht_id
      where membership.id = p_subject_id
    )
  end, '{}'::jsonb);
$function$;

create function public.bluedeck_report_member(
  p_user_id uuid,
  p_kind text,
  p_subject_id text,
  p_member_id uuid,
  p_reason text,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  person record;
  note_text text := btrim(coalesce(p_note, ''));
begin
  select behind.*
  into person
  from private.bluedeck_person_behind(
    p_user_id, p_kind, p_subject_id, p_member_id
  ) as behind;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if person.person_id = p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'yourself');
  end if;
  -- Sent once more after a lost answer it is no second report. Everything else
  -- is: what somebody adds later must not replace what was seen before.
  if exists (
    select 1
    from private.bluedeck_reports as report
    where report.reporter_user_id = p_user_id
      and report.reported_user_id = person.person_id
      and report.kind = p_kind
      and report.subject_id = person.subject_id
      and report.reason = p_reason
      and report.note = note_text
      and report.created_at > statement_timestamp() - interval '10 minutes'
  ) then
    return jsonb_build_object('ok', true);
  end if;
  if (
    select count(*)
    from private.bluedeck_reports as report
    where report.reporter_user_id = p_user_id
      and report.created_at > statement_timestamp() - interval '1 day'
  ) >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'too_many');
  end if;

  insert into private.bluedeck_reports (
    reporter_user_id, reported_user_id, kind, subject_id, reason, note, content
  )
  values (
    p_user_id,
    person.person_id,
    p_kind,
    person.subject_id,
    p_reason,
    note_text,
    private.bluedeck_reported_content(
      p_kind, person.subject_id, person.person_id
    )
  );
  return jsonb_build_object('ok', true);
end;
$function$;

-- 5. Deciding about a report ------------------------------------------------

alter table public.job_posts
  drop constraint job_posts_closure_reason_check,
  add constraint job_posts_closure_reason_check check (
    (
      status = 'closed'
      and closure_reason in ('expired', 'cancelled', 'filled', 'removed')
    )
    or (status <> 'closed' and closure_reason is null)
  );

-- Runs after the trigger that decides why a post closes.
create function private.bluedeck_mark_removed_job_post()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.status = 'closed'
    and old.status <> 'closed'
    and coalesce(current_setting('bluedeck.job_post_removal', true), '')
      = new.id::text
  then
    new.closure_reason := 'removed';
  end if;
  return new;
end;
$function$;

create trigger job_posts_x_removed
before update on public.job_posts
for each row execute function private.bluedeck_mark_removed_job_post();

-- The history of a post must not say that its employer took it down.
create or replace function public.log_job_post_event()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  event_action text;
  event_actor uuid;
begin
  if tg_op = 'INSERT' then
    event_action := case
      when new.status = 'published' then 'published'
      else 'created'
    end;
  elsif new.status is not distinct from old.status then
    event_action := 'updated';
  elsif old.status = 'published' and new.status = 'draft' then
    event_action := 'unpublished';
  elsif old.status = 'closed' and new.status = 'draft' then
    event_action := 'reopened';
  elsif new.status = 'published' then
    event_action := 'published';
  elsif new.status = 'closed' then
    event_action := 'closed';
  end if;

  event_actor := case
    when tg_op = 'UPDATE'
      and old.status <> 'closed'
      and new.status = 'closed'
      and new.closure_reason in ('expired', 'removed')
    then null
    when tg_op = 'INSERT' then new.created_by
    else new.updated_by
  end;

  insert into public.job_post_events (
    job_post_id,
    actor_user_id,
    action,
    from_status,
    to_status,
    version,
    created_at
  )
  values (
    new.id,
    event_actor,
    event_action,
    case when tg_op = 'INSERT' then null else old.status end,
    new.status,
    new.version,
    new.updated_at
  );

  return new;
end;
$function$;

create function public.bluedeck_count_open_reports()
returns integer
language sql
stable
security definer
set search_path to ''
as $function$
  select count(*)::integer
  from private.bluedeck_reports as report
  where report.status = 'open';
$function$;

create function public.bluedeck_list_reports_for_admin(
  p_admin_user_id uuid,
  p_status text,
  p_limit integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  found_reports jsonb;
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);

  -- What waits longest comes first; of the closed ones the latest.
  select coalesce(
    jsonb_agg(entry.report order by entry.place), '[]'::jsonb
  )
  into found_reports
  from (
    select
      row_number() over (
        order by
          case when report.status = 'open' then report.created_at end,
          report.decided_at desc,
          report.id
      ) as place,
      jsonb_build_object(
        'id', report.id,
        'kind', report.kind,
        'subjectId', report.subject_id,
        'reason', report.reason,
        'note', report.note,
        'content', report.content,
        'createdAt', report.created_at,
        'status', report.status,
        'outcome', report.outcome,
        'decidedAt', report.decided_at,
        'decisionNote', report.decision_note,
        'liftedAt', report.lifted_at,
        'reporter', case when report.reporter_user_id is not null then
          private.bluedeck_person_name(report.reporter_user_id)
        end,
        'person', jsonb_build_object(
          'name', private.bluedeck_person_name(account.id),
          'email', account.email,
          'role', entitlement.account_role,
          'administrator', coalesce(
            account.raw_app_meta_data -> 'bluedeck_admin' = 'true'::jsonb,
            false
          ),
          'suspended', coalesce(
            account.banned_until > statement_timestamp(), false
          ),
          'reports', (
            select count(*)
            from private.bluedeck_reports as other
            where other.reported_user_id = account.id
          )
        )
      ) as report
    from private.bluedeck_reports as report
    inner join auth.users as account on account.id = report.reported_user_id
    left join public.marketplace_entitlements as entitlement
      on entitlement.user_id = account.id
    where report.status = p_status
    order by place
    limit least(greatest(coalesce(p_limit, 100), 1), 200)
  ) as entry;
  return found_reports;
end;
$function$;

-- 'no_problem', 'content_removed', 'account_suspended', or 'lift' to take a
-- measure back. A job post that was taken down stays closed; the employer can
-- write a new one.
create function public.bluedeck_decide_report(
  p_admin_user_id uuid,
  p_report_id uuid,
  p_decision text,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  target private.bluedeck_reports%rowtype;
  note_text text := left(btrim(coalesce(p_note, '')), 500);
  place record;
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);
  if p_decision is null or p_decision not in (
    'no_problem', 'content_removed', 'account_suspended', 'lift'
  ) then
    raise exception using
      errcode = '22023',
      message = 'This is not a decision about a report.';
  end if;

  -- The person first and then the reports, as when an account is deleted.
  perform 1
  from auth.users as account
  where account.id = (
    select report.reported_user_id
    from private.bluedeck_reports as report
    where report.id = p_report_id
  )
  for no key update;
  select report.*
  into target
  from private.bluedeck_reports as report
  where report.id = p_report_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if p_decision = 'lift' then
    if target.status <> 'closed' or target.lifted_at is not null then
      return jsonb_build_object('ok', false, 'reason', 'not_possible');
    end if;
    if target.outcome = 'account_suspended' then
      update auth.users as account
      set banned_until = null
      where account.id = target.reported_user_id;
      -- The suspension took this person off the yachts, so that ends as well.
      for place in
        select membership.id, membership.start_date
        from private.membership_authority_quarantine as note
        inner join public.yacht_crew_memberships as membership
          on membership.id = note.membership_id
        inner join public.crew_profiles as profile
          on profile.id = membership.crew_profile_id
        where profile.user_id = target.reported_user_id
          and membership.status = 'inactive'
          and note.reason = 'active_membership_account_disabled'
          and note.quarantined_at >= (
            select min(report.decided_at)
            from private.bluedeck_reports as report
            where report.reported_user_id = target.reported_user_id
              and report.outcome = 'account_suspended'
              and report.lifted_at is null
          )
        order by membership.id
        for update of membership
      loop
        update public.yacht_crew_memberships as membership
        set status = 'active'
        where membership.id = place.id;
        -- Coming on board sets the day; here it is the same stay as before.
        update public.yacht_crew_memberships as membership
        set start_date = place.start_date
        where membership.id = place.id;
        delete from private.membership_authority_quarantine as note
        where note.membership_id = place.id;
      end loop;
    elsif target.outcome = 'content_removed' and target.kind = 'crew' then
      delete from private.bluedeck_hidden_profiles as hidden
      where hidden.crew_profile_id = target.subject_id;
    else
      return jsonb_build_object('ok', false, 'reason', 'not_possible');
    end if;
    update private.bluedeck_reports as report
    set lifted_at = statement_timestamp()
    where report.reported_user_id = target.reported_user_id
      and report.outcome = target.outcome
      and report.lifted_at is null
      and (
        target.outcome = 'account_suspended'
        or (
          report.kind = target.kind and report.subject_id = target.subject_id
        )
      );
    return jsonb_build_object('ok', true);
  end if;

  if target.status <> 'open' then
    return jsonb_build_object('ok', false, 'reason', 'already_decided');
  end if;

  if p_decision = 'content_removed' then
    if target.kind = 'crew' then
      insert into private.bluedeck_hidden_profiles (crew_profile_id)
      values (target.subject_id)
      on conflict (crew_profile_id) do nothing;
    elsif target.kind = 'job' then
      perform set_config(
        'bluedeck.job_post_removal', target.subject_id::text, true
      );
      update public.job_posts as post
      set status = 'closed',
          updated_by = post.created_by
      where post.id = target.subject_id
        and post.status in ('draft', 'published');
      perform set_config('bluedeck.job_post_removal', '', true);
    else
      return jsonb_build_object('ok', false, 'reason', 'not_possible');
    end if;
  elsif p_decision = 'account_suspended' then
    if exists (
      select 1
      from auth.users as account
      where account.id = target.reported_user_id
        and account.raw_app_meta_data -> 'bluedeck_admin' = 'true'::jsonb
    ) then
      return jsonb_build_object('ok', false, 'reason', 'administrator');
    end if;
    -- A note about an earlier time would hide the one about this suspension.
    delete from private.membership_authority_quarantine as note
    using public.yacht_crew_memberships as membership,
      public.crew_profiles as profile
    where membership.id = note.membership_id
      and membership.status = 'active'
      and profile.id = membership.crew_profile_id
      and profile.user_id = target.reported_user_id;
    -- The sign-in service cannot read "for ever"; a hundred years will do.
    update auth.users as account
    set banned_until = statement_timestamp() + interval '100 years'
    where account.id = target.reported_user_id;
    delete from auth.sessions as account_session
    where account_session.user_id = target.reported_user_id;
  end if;

  -- One decision answers everybody who reported the same.
  update private.bluedeck_reports as report
  set status = 'closed',
      outcome = p_decision,
      decided_by = p_admin_user_id,
      decided_at = statement_timestamp(),
      decision_note = note_text
  where report.status = 'open'
    and (
      report.id = target.id
      or (
        p_decision = 'account_suspended'
        and report.reported_user_id = target.reported_user_id
      )
      or (
        p_decision = 'content_removed'
        and report.kind = target.kind
        and report.subject_id = target.subject_id
      )
    );
  return jsonb_build_object('ok', true);
end;
$function$;

create function public.bluedeck_profile_is_hidden(p_crew_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from private.bluedeck_hidden_profiles as hidden
    where hidden.crew_profile_id = p_crew_profile_id
  );
$function$;

-- The sign-in service speaks of a suspended account before it looks at the
-- password. Only whoever knows the password is told.
create function public.bluedeck_account_is_suspended(
  p_email text,
  p_password text
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  suspended_user uuid;
begin
  select account.id
  into suspended_user
  from auth.users as account
  where account.email = lower(btrim(p_email))
    and account.banned_until > statement_timestamp()
    and account.deleted_at is null;
  return found
    and public.bluedeck_check_account_password(suspended_user, p_password)
      = 'correct';
end;
$function$;

-- The directory leaves out hidden profiles.
create or replace function public.bluedeck_public_crew_page(
  p_before_updated_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 48
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  safe_limit integer := least(greatest(coalesce(p_limit, 48), 1), 48);
  page_rows jsonb;
  page_has_more boolean;
begin
  if (p_before_updated_at is null) <> (p_before_id is null) then
    raise exception using
      errcode = '22023',
      message = 'A complete crew directory cursor is required.';
  end if;

  with eligible as (
    select
      profile.*,
      coalesce(profile.updated_at, profile.created_at) as cursor_updated_at
    from public.crew_profiles as profile
    inner join public.marketplace_entitlements as entitlement
      on entitlement.user_id = profile.user_id
     and entitlement.account_role in ('crew', 'captain')
    inner join auth.users as account
      on account.id = profile.user_id
     and account.email_confirmed_at is not null
     and account.deleted_at is null
     and (
       account.banned_until is null
       or account.banned_until <= statement_timestamp()
     )
    where profile.status = 'active'
      and profile.user_id is not null
      and profile.public_crew_id is not null
      and upper(btrim(profile.public_crew_id)) ~ '^[A-Z0-9_-]{1,64}$'
      and private.bluedeck_crew_availability_status(profile.notes) <>
        'Not available'
      and not exists (
        select 1
        from private.bluedeck_hidden_profiles as hidden
        where hidden.crew_profile_id = profile.id
      )
      and (
        p_before_updated_at is null
        or (
          coalesce(profile.updated_at, profile.created_at),
          profile.id
        ) < (p_before_updated_at, p_before_id)
      )
  ),
  selected as (
    select eligible.*
    from eligible
    order by eligible.cursor_updated_at desc, eligible.id desc
    limit safe_limit + 1
  ),
  projected as (
    select
      selected.id,
      selected.user_id,
      upper(btrim(selected.public_crew_id)) as public_crew_id,
      selected.status,
      left(coalesce(selected.full_name, ''), 120) as full_name,
      case when nullif(btrim(selected.email), '') is null then '' else 'provided' end as email,
      case when nullif(btrim(selected.phone), '') is null then '' else 'provided' end as phone,
      private.bluedeck_snapshot_media_path(
        selected.profile_photo_url,
        selected.id,
        selected.user_id
      ) as profile_photo_url,
      left(coalesce(selected.current_position, ''), 120) as current_position,
      private.bluedeck_snapshot_text_array(
        to_jsonb(selected.current_positions), 8, 120
      ) as current_positions,
      private.bluedeck_snapshot_text_array(
        to_jsonb(selected.seeking_positions), 30, 120
      ) as seeking_positions,
      left(coalesce(selected.location, ''), 120) as location,
      left(coalesce(selected.nationality, ''), 80) as nationality,
      left(coalesce(selected.gender, ''), 60) as gender,
      case when selected.date_of_birth is null then '' else 'provided' end as date_of_birth,
      selected.height_cm,
      selected.weight_kg,
      left(coalesce(selected.smoker, ''), 60) as smoker,
      left(coalesce(selected.visible_tattoos, ''), 120) as visible_tattoos,
      repeat('x', least(char_length(coalesce(selected.bio, '')), 200)) as bio,
      private.bluedeck_snapshot_languages(
        to_jsonb(selected.languages)
      ) as languages,
      private.bluedeck_snapshot_text_array(
        to_jsonb(selected.personal_skills), 30, 120
      ) as personal_skills,
      private.bluedeck_snapshot_text_array(
        to_jsonb(selected.personal_characteristics), 30, 120
      ) as personal_characteristics,
      private.bluedeck_snapshot_text_array(
        to_jsonb(selected.work_preferences), 30, 120
      ) as work_preferences,
      case
        when left(
          coalesce(selected.notes, ''),
          length('__BLUDECK_FIND_CREW__')
        ) = '__BLUDECK_FIND_CREW__'
          then left(split_part(selected.notes, E'\n', 1), 1000)
        else ''
      end as notes,
      selected.created_at,
      selected.cursor_updated_at as updated_at,
      selected.cursor_updated_at as _cursor_updated_at,
      selected.id as _cursor_id,
      coalesce(
        (
          select jsonb_agg(experience.row_data order by experience.created_at desc)
          from (
            select
              experience_record.created_at,
              jsonb_build_object(
                'crew_profile_id', selected.id,
                'yacht_name', case
                  when nullif(btrim(experience_record.yacht_name), '') is null then ''
                  else 'provided'
                end,
                'yacht_type', case
                  when experience_record.yacht_type = '__BLUDECK_OTHER_WORK__'
                    then '__BLUDECK_OTHER_WORK__'
                  when nullif(btrim(experience_record.yacht_type), '') is null then ''
                  else 'provided'
                end,
                'yacht_program', case
                  when nullif(btrim(experience_record.yacht_program), '') is null then ''
                  else 'provided'
                end,
                'yacht_size', case
                  when nullif(btrim(experience_record.yacht_size), '') is null then ''
                  else 'provided'
                end,
                'location', case
                  when nullif(btrim(experience_record.location), '') is null then ''
                  else 'provided'
                end,
                'position', case
                  when nullif(btrim(experience_record.position), '') is null then ''
                  else 'provided'
                end,
                'start_date', case
                  when experience_record.start_date is null then '' else 'provided'
                end,
                'end_date', case
                  when experience_record.end_date is null then '' else 'provided'
                end,
                'description', repeat(
                  'x',
                  least(char_length(coalesce(experience_record.description, '')), 160)
                )
              ) as row_data
            from public.crew_experiences as experience_record
            where experience_record.crew_profile_id = selected.id
            order by experience_record.created_at desc, experience_record.id desc
            limit 3
          ) as experience
        ),
        '[]'::jsonb
      ) as _experiences,
      coalesce(
        (
          select greatest(
            extract(year from current_date)::integer
              - min(extract(year from experience_record.start_date))::integer,
            1
          )
          from public.crew_experiences as experience_record
          where experience_record.crew_profile_id = selected.id
            and experience_record.start_date is not null
            and coalesce(experience_record.yacht_type, '') <>
              '__BLUDECK_OTHER_WORK__'
        ),
        0
      ) as _experience_years
    from selected
    order by selected.cursor_updated_at desc, selected.id desc
    limit safe_limit
  )
  select
    coalesce(
      jsonb_agg(to_jsonb(projected) order by projected._cursor_updated_at desc, projected._cursor_id desc),
      '[]'::jsonb
    ),
    (select count(*) > safe_limit from selected)
  into page_rows, page_has_more
  from projected;

  return jsonb_build_object(
    'rows', page_rows,
    'has_more', coalesce(page_has_more, false)
  );
end;
$function$;

create or replace function private.bluedeck_account_overview(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'role', entitlement.account_role,
    'position', coalesce(
      nullif(btrim(crew.current_position), ''),
      nullif(btrim(crew.current_positions[1]), ''),
      ''
    ),
    'canPublishJobs', private.bluedeck_has_job_publisher_authority(account.id),
    'crewId', coalesce(crew.public_crew_id, ''),
    'profileHidden', exists (
      select 1
      from private.bluedeck_hidden_profiles as hidden
      where hidden.crew_profile_id = crew.id
    ),
    -- Only the own blocks: that somebody blocked this member is not told.
    'blocksPeople', exists (
      select 1
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = account.id
    ),
    'complete', entitlement.user_id is not null
      and base.id is not null
      and crew.id is not null
  )
  from auth.users as account
  left join public.marketplace_entitlements as entitlement
    on entitlement.user_id = account.id
  left join public.profiles as base
    on base.id = account.id
  left join public.crew_profiles as crew
    on crew.user_id = account.id
  where account.id = p_user_id
    and account.deleted_at is null;
$function$;

-- 6. Leaving BlueDeck, the own data and the nightly job ---------------------

-- However an account is deleted, its conversations go with it. A report by
-- this person can still be decided, without the name and the own messages.
create function private.bluedeck_forget_conversations_of_account()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  delete from private.bluedeck_conversations as conversation
  using private.bluedeck_conversation_members as membership
  where membership.conversation_id = conversation.id
    and membership.user_id = old.id;

  update private.bluedeck_reports as report
  set content = jsonb_build_object('messages', coalesce(
    (
      select jsonb_agg(message.value order by message.ordinality)
      from jsonb_array_elements(report.content -> 'messages')
        with ordinality as message (value, ordinality)
      where message.value ->> 'from' = 'reported'
    ),
    '[]'::jsonb
  ))
  where report.reporter_user_id = old.id
    and report.content ? 'messages';
  return old;
end;
$function$;

create trigger auth_users_forget_conversations
before delete on auth.users
for each row execute function private.bluedeck_forget_conversations_of_account();

alter function public.bluedeck_export_account(uuid) set schema private;
alter function private.bluedeck_export_account(uuid)
  rename to bluedeck_export_account_records;

create function public.bluedeck_export_account(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select private.bluedeck_export_account_records(p_user_id)
    || jsonb_build_object(
      'conversations', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'with', private.bluedeck_person_name(membership.other_user_id),
          'about', private.bluedeck_conversation_occasion(
            p_user_id,
            membership.other_user_id,
            conversation.job_post_id,
            conversation.yacht_id
          ),
          'messages', (
            select jsonb_agg(jsonb_build_object(
              'mine', message.sender_user_id = p_user_id,
              'text', message.body,
              'at', message.created_at
            ) order by message.id)
            from private.bluedeck_messages as message
            where message.conversation_id = conversation.id
              and message.id > membership.cleared_message_id
          )
        ) order by conversation.last_message_at desc), '[]'::jsonb)
        from private.bluedeck_conversation_members as membership
        inner join private.bluedeck_conversations as conversation
          on conversation.id = membership.conversation_id
        where membership.user_id = p_user_id
          and conversation.last_message_id > membership.cleared_message_id
      ),
      'blockedPeople', public.bluedeck_list_blocks(p_user_id),
      'reports', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'reported', report.kind,
          'reason', report.reason,
          'notes', report.note,
          'status', report.status,
          'sentAt', report.created_at
        ) order by report.created_at), '[]'::jsonb)
        from private.bluedeck_reports as report
        where report.reporter_user_id = p_user_id
      )
    );
$function$;

create function private.bluedeck_purge_conversations_and_reports()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  purged_conversations integer;
begin
  -- Two years after the last message, and at once what nobody wrote in.
  delete from private.bluedeck_conversations as conversation
  where conversation.last_message_at < statement_timestamp() - interval '2 years'
    or (
      conversation.last_message_id is null
      and conversation.created_at < statement_timestamp() - interval '2 days'
    )
    or not exists (
      select 1
      from private.bluedeck_conversation_members as membership
      where membership.conversation_id = conversation.id
    );
  get diagnostics purged_conversations = row_count;
  delete from private.bluedeck_conversation_openings as opening
  where opening.opened_at < statement_timestamp() - interval '2 days';

  -- A report stays as long as its measure is in force.
  delete from private.bluedeck_reports as report
  where report.status = 'closed'
    and coalesce(report.lifted_at, report.decided_at) <
      statement_timestamp() - interval '1 year'
    and (
      report.outcome = 'no_problem'
      or report.lifted_at is not null
      or (report.outcome = 'content_removed' and report.kind = 'job')
    );
  return purged_conversations;
end;
$function$;

alter function private.bluedeck_run_retention_database_phase(
  integer, integer, integer
) rename to bluedeck_purge_yacht_and_account_records;

create function private.bluedeck_run_retention_database_phase(
  p_checklist_limit integer default 200,
  p_orphan_limit integer default 500,
  p_invitation_limit integer default 500
)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  select private.bluedeck_purge_yacht_and_account_records(
      p_checklist_limit, p_orphan_limit, p_invitation_limit
    )
    || jsonb_build_object(
      'purgedConversations',
      private.bluedeck_purge_conversations_and_reports()
    );
$function$;

-- Rights: every answer goes through the server ------------------------------

revoke all on function
  private.bluedeck_is_objectionable(text, boolean),
  private.bluedeck_refuse_objectionable_text(),
  private.bluedeck_person_name(uuid),
  private.bluedeck_are_apart(uuid, uuid),
  private.bluedeck_is_out_of_reach(uuid, uuid),
  private.bluedeck_is_behind_block(uuid, uuid, uuid),
  private.bluedeck_person_behind(uuid, text, text, uuid),
  private.bluedeck_guard_application_blocks(),
  private.bluedeck_refuse_blocked_pair(uuid, uuid),
  private.bluedeck_guard_invitation_blocks(),
  private.bluedeck_guard_team_blocks(),
  private.bluedeck_conversation_state(uuid, uuid),
  private.bluedeck_current_opening(uuid, uuid),
  private.bluedeck_conversation_occasion(uuid, uuid, uuid, uuid),
  private.bluedeck_reported_content(text, uuid, uuid),
  private.bluedeck_mark_removed_job_post(),
  private.bluedeck_forget_conversations_of_account(),
  private.bluedeck_export_account_records(uuid),
  private.bluedeck_purge_conversations_and_reports(),
  private.bluedeck_purge_yacht_and_account_records(integer, integer, integer),
  private.bluedeck_run_retention_database_phase(integer, integer, integer)
  from public, anon, authenticated, service_role;

revoke all on function
  public.bluedeck_is_name_refused(text),
  public.bluedeck_block_member(uuid, text, text, uuid),
  public.bluedeck_unblock_member(uuid, uuid),
  public.bluedeck_list_blocks(uuid),
  public.bluedeck_find_block(uuid, text, text, uuid),
  public.bluedeck_member_is_out_of_reach(uuid, uuid),
  public.bluedeck_people_to_hide(uuid),
  public.bluedeck_open_conversation(uuid, text, text, uuid),
  public.bluedeck_send_message(uuid, uuid, text, uuid),
  public.bluedeck_list_conversations(uuid, integer),
  public.bluedeck_read_conversation(uuid, uuid, bigint, integer),
  public.bluedeck_mark_conversation_read(uuid, uuid, bigint),
  public.bluedeck_clear_conversation(uuid, uuid),
  public.bluedeck_count_unread_conversations(uuid),
  public.bluedeck_report_member(uuid, text, text, uuid, text, text),
  public.bluedeck_count_open_reports(),
  public.bluedeck_list_reports_for_admin(uuid, text, integer),
  public.bluedeck_decide_report(uuid, uuid, text, text),
  public.bluedeck_profile_is_hidden(uuid),
  public.bluedeck_account_is_suspended(text, text),
  public.bluedeck_export_account(uuid)
  from public, anon, authenticated;
grant execute on function
  public.bluedeck_is_name_refused(text),
  public.bluedeck_block_member(uuid, text, text, uuid),
  public.bluedeck_unblock_member(uuid, uuid),
  public.bluedeck_list_blocks(uuid),
  public.bluedeck_find_block(uuid, text, text, uuid),
  public.bluedeck_member_is_out_of_reach(uuid, uuid),
  public.bluedeck_people_to_hide(uuid),
  public.bluedeck_open_conversation(uuid, text, text, uuid),
  public.bluedeck_send_message(uuid, uuid, text, uuid),
  public.bluedeck_list_conversations(uuid, integer),
  public.bluedeck_read_conversation(uuid, uuid, bigint, integer),
  public.bluedeck_mark_conversation_read(uuid, uuid, bigint),
  public.bluedeck_clear_conversation(uuid, uuid),
  public.bluedeck_count_unread_conversations(uuid),
  public.bluedeck_report_member(uuid, text, text, uuid, text, text),
  public.bluedeck_count_open_reports(),
  public.bluedeck_list_reports_for_admin(uuid, text, integer),
  public.bluedeck_decide_report(uuid, uuid, text, text),
  public.bluedeck_profile_is_hidden(uuid),
  public.bluedeck_account_is_suspended(text, text),
  public.bluedeck_export_account(uuid)
  to service_role;

commit;
