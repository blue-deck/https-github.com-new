-- Members learn what happened without having to look for it.
--
-- 1. The language a member is written to in, and the topics switched off.
-- 2. The devices that are told at once. Signing out removes a device.
-- 3. The notifications: facts only, the text is made for whoever reads it.
-- 4. What still has to go to a device or to an e-mail address.
-- 5. Searches for job posts a member wants to hear about.
-- 6. How a notification is made.
-- 7. What members are told about, and one look a day at what runs out.
-- 8. What the site asks for.
-- 9. The data copy, the nightly job and the rounds of delivery.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2027-01-01', true);

-- 1. Settings ---------------------------------------------------------------

create table private.bluedeck_notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The one last chosen on the site; unknown until then.
  language text check (language in ('en', 'tr')),
  -- Only what was switched off: a new topic is on for everybody.
  topics_off text[] not null default '{}' check (
    topics_off <@ array['work', 'yacht', 'messages', 'documents']
  ),
  by_email boolean not null default true,
  -- The last e-mail: nobody gets one after the other.
  emailed_at timestamptz
);

-- 2. Devices ----------------------------------------------------------------

create table private.bluedeck_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Whoever signs out, or is signed out, hears nothing more on that device.
  session_id uuid not null unique
    references auth.sessions (id) on delete cascade,
  -- Where the push service of the browser takes a message, and the keys that
  -- only let this browser read it.
  address text not null unique
    check (char_length(address) between 20 and 1024),
  secrets jsonb not null,
  language text not null check (language in ('en', 'tr')),
  created_at timestamptz not null default statement_timestamp(),
  last_seen_at timestamptz not null default statement_timestamp()
);
create index bluedeck_push_devices_user_idx
  on private.bluedeck_push_devices (user_id);

-- One row with the keys of the delivery.
create table private.bluedeck_delivery_keys (
  only_row boolean primary key default true check (only_row),
  -- They prove to the push services that a message comes from BlueDeck. The
  -- site makes them the first time a device asks.
  push_public_key text,
  push_private_key text,
  -- For the service that sends the e-mails. An administrator enters it; until
  -- then nothing goes out by e-mail.
  mail_key text check (char_length(mail_key) between 20 and 300),
  -- What the database shows the site when it asks for a round of delivery.
  wake_address text not null,
  wake_key text not null,
  check ((push_public_key is null) = (push_private_key is null))
);
insert into private.bluedeck_delivery_keys (wake_address, wake_key)
values (
  'https://www.bluedeck.app/api/maintenance/deliveries',
  replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);

-- 3. Notifications ----------------------------------------------------------

create table private.bluedeck_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'application_received', 'application_shared', 'application_decided',
    'application_closed', 'job_ending', 'job_ended', 'job_removed',
    'job_match',
    'crew_invited', 'invitation_answered', 'crew_left', 'crew_removed',
    'team_invited', 'team_accepted',
    'checklist_assigned', 'checklist_returned', 'checklist_done',
    'checklists_due',
    'document_expiring',
    'profile_hidden', 'report_received', 'support_message'
  )),
  -- What happens again to the same subject replaces the entry.
  subject text not null check (char_length(subject) between 1 and 120),
  -- An entry goes with whom or what it is about.
  about_user_id uuid references auth.users (id) on delete cascade,
  yacht_id uuid references public.yachts (id) on delete cascade,
  job_post_id uuid references public.job_posts (id) on delete cascade,
  facts jsonb not null,
  link text not null check (link ~ '^/[a-z]' and char_length(link) <= 200),
  created_at timestamptz not null default statement_timestamp(),
  read_at timestamptz,
  unique (user_id, kind, subject)
);
create index bluedeck_notifications_unread_idx
  on private.bluedeck_notifications (user_id) where read_at is null;
create index bluedeck_notifications_list_idx
  on private.bluedeck_notifications (user_id, id desc);
create index bluedeck_notifications_about_idx
  on private.bluedeck_notifications (about_user_id)
  where about_user_id is not null;
create index bluedeck_notifications_yacht_idx
  on private.bluedeck_notifications (yacht_id) where yacht_id is not null;
create index bluedeck_notifications_job_post_idx
  on private.bluedeck_notifications (job_post_id)
  where job_post_id is not null;
create index bluedeck_notifications_subject_idx
  on private.bluedeck_notifications (subject);

-- 4. Deliveries -------------------------------------------------------------

create table private.bluedeck_deliveries (
  id bigint generated always as identity primary key,
  -- Empty for an invitation to somebody who has no account yet.
  user_id uuid references auth.users (id) on delete cascade,
  -- Empty for an e-mail.
  device_id uuid
    references private.bluedeck_push_devices (id) on delete cascade,
  notification_id bigint
    references private.bluedeck_notifications (id) on delete cascade,
  conversation_id uuid
    references private.bluedeck_conversations (id) on delete cascade,
  invitation_id uuid references public.crew_invitations (id) on delete cascade,
  due_at timestamptz not null default statement_timestamp(),
  attempts integer not null default 0,
  created_at timestamptz not null default statement_timestamp(),
  check (num_nonnulls(notification_id, conversation_id, invitation_id) = 1),
  check ((user_id is null) = (invitation_id is not null)),
  unique nulls not distinct (
    device_id, user_id, notification_id, conversation_id, invitation_id
  )
);
create index bluedeck_deliveries_due_idx
  on private.bluedeck_deliveries (due_at);
create index bluedeck_deliveries_user_idx
  on private.bluedeck_deliveries (user_id);
create index bluedeck_deliveries_notification_idx
  on private.bluedeck_deliveries (notification_id);
create index bluedeck_deliveries_conversation_idx
  on private.bluedeck_deliveries (conversation_id);
create index bluedeck_deliveries_invitation_idx
  on private.bluedeck_deliveries (invitation_id);

-- 5. Searches ---------------------------------------------------------------

create table private.bluedeck_job_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- As it stands in the address of the job page; empty for every new post.
  search text not null check (char_length(search) <= 600),
  created_at timestamptz not null default statement_timestamp(),
  unique (user_id, search)
);

-- Published posts the site has not compared with those searches yet.
create table private.bluedeck_unmatched_job_posts (
  job_post_id uuid primary key
    references public.job_posts (id) on delete cascade,
  created_at timestamptz not null default statement_timestamp()
);

alter table private.bluedeck_notification_settings enable row level security;
alter table private.bluedeck_push_devices enable row level security;
alter table private.bluedeck_delivery_keys enable row level security;
alter table private.bluedeck_notifications enable row level security;
alter table private.bluedeck_deliveries enable row level security;
alter table private.bluedeck_job_alerts enable row level security;
alter table private.bluedeck_unmatched_job_posts enable row level security;
revoke all on table
  private.bluedeck_notification_settings,
  private.bluedeck_push_devices,
  private.bluedeck_delivery_keys,
  private.bluedeck_notifications,
  private.bluedeck_deliveries,
  private.bluedeck_job_alerts,
  private.bluedeck_unmatched_job_posts
  from public, anon, authenticated, service_role;

-- 6. How a notification is made ----------------------------------------------

-- The switch in the settings a kind belongs to. What BlueDeck decided about a
-- member, and what an administrator has to answer, cannot be switched off.
create function private.bluedeck_notification_topic(p_kind text)
returns text
language sql
immutable
set search_path to ''
as $function$
  select case
    when p_kind in (
      'job_removed', 'profile_hidden', 'report_received', 'support_message'
    ) then 'always'
    when p_kind like 'application%' or p_kind like 'job%' then 'work'
    when p_kind = 'document_expiring' then 'documents'
    else 'yacht'
  end;
$function$;

-- At once to every device, and by e-mail to whoever has not looked by then.
-- What comes up within three hours of an e-mail waits for the next one.
create function private.bluedeck_send_out(
  p_user_id uuid,
  p_topic text,
  p_notification_id bigint,
  p_conversation_id uuid,
  p_email_after interval
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  settings private.bluedeck_notification_settings;
begin
  select chosen.*
  into settings
  from private.bluedeck_notification_settings as chosen
  where chosen.user_id = p_user_id;
  if p_topic = any (settings.topics_off) then
    return;
  end if;

  insert into private.bluedeck_deliveries (
    user_id, device_id, notification_id, conversation_id
  )
  select p_user_id, device.id, p_notification_id, p_conversation_id
  from private.bluedeck_push_devices as device
  where device.user_id = p_user_id;

  if p_email_after is not null
    and settings.by_email is not false
    and exists (
      select 1
      from private.bluedeck_delivery_keys as keys
      where keys.mail_key is not null
    )
  then
    insert into private.bluedeck_deliveries (
      user_id, notification_id, conversation_id, due_at
    )
    values (
      p_user_id, p_notification_id, p_conversation_id,
      greatest(
        statement_timestamp() + p_email_after,
        settings.emailed_at + interval '3 hours'
      )
    )
    on conflict do nothing;
  end if;
end;
$function$;

-- What somebody does on BlueDeck never fails because of the note about it, and
-- never waits long for it: less than the time after which the database looks
-- for two actions that wait for each other.
create function private.bluedeck_notify(
  p_user_id uuid,
  p_kind text,
  p_subject text,
  p_link text,
  p_facts jsonb,
  p_about_user_id uuid default null,
  p_yacht_id uuid default null,
  p_job_post_id uuid default null
)
returns void
language plpgsql
security definer
set search_path to ''
set lock_timeout to '300ms'
as $function$
declare
  entry_id bigint;
begin
  if p_user_id is null or p_user_id is not distinct from p_about_user_id then
    return;
  end if;
  -- An account that is being deleted at this very moment is not waited for:
  -- its end may in turn wait for what this action holds.
  if (
    select count(*)
    from (
      select account.id
      from auth.users as account
      where account.id in (p_user_id, p_about_user_id)
      for key share skip locked
    ) as present
  ) < num_nonnulls(p_user_id, p_about_user_id) then
    return;
  end if;
  delete from private.bluedeck_notifications as entry
  where entry.user_id = p_user_id
    and entry.kind = p_kind
    and entry.subject = p_subject;
  insert into private.bluedeck_notifications as entry (
    user_id, kind, subject, about_user_id, yacht_id, job_post_id, facts, link
  )
  values (
    p_user_id, p_kind, p_subject, p_about_user_id, p_yacht_id, p_job_post_id,
    (
      -- A name or a title somebody made endlessly long fits on no phone.
      select coalesce(jsonb_object_agg(
        fact.key,
        case jsonb_typeof(fact.value)
          when 'string' then to_jsonb(left(fact.value #>> '{}', 160))
          else fact.value
        end
      ), '{}')
      from jsonb_each(p_facts) as fact
      where fact.value <> 'null'
    ),
    p_link
  )
  returning entry.id into entry_id;

  perform private.bluedeck_send_out(
    p_user_id,
    private.bluedeck_notification_topic(p_kind),
    entry_id,
    null,
    -- The daily work on board is worth a line on the phone, not an e-mail.
    case when p_kind not in (
      'application_shared', 'application_closed', 'job_ending', 'crew_left',
      'team_accepted', 'checklist_assigned', 'checklist_returned',
      'checklist_done', 'checklists_due'
    ) then interval '10 minutes' end
  );
exception
  when others then
    raise warning 'A notification (%) was not made: % %',
      p_kind, sqlstate, sqlerrm;
end;
$function$;

-- What is over or answered needs no entry any more.
create function private.bluedeck_forget_notifications(
  p_kinds text[],
  p_subject text
)
returns void
language plpgsql
security definer
set search_path to ''
set lock_timeout to '300ms'
as $function$
begin
  delete from private.bluedeck_notifications as entry
  where entry.subject = p_subject
    and entry.kind = any (p_kinds);
exception
  when others then
    raise warning 'Old notifications were not removed: % %', sqlstate, sqlerrm;
end;
$function$;

-- 7. What members are told about ---------------------------------------------

create function private.bluedeck_note_application()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  post record;
  person uuid;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;
  select
    job.id,
    job.created_by,
    jsonb_build_object(
      'title', coalesce(nullif(btrim(job.position), ''), job.title),
      'number', job.listing_number
    ) as facts
  into post
  from public.job_posts as job
  where job.id = new.job_post_id;

  if new.status = 'submitted' then
    perform private.bluedeck_notify(
      post.created_by,
      'application_received',
      new.id::text,
      format('/hiring/jobs/%s/applications/%s', post.id, new.id),
      post.facts || jsonb_build_object('name', new.applicant_name_snapshot),
      new.applicant_user_id,
      null,
      post.id
    );
  elsif new.status = 'withdrawn' then
    -- The employer no longer sees the application either.
    perform private.bluedeck_forget_notifications(
      array[
        'application_received', 'application_shared', 'application_decided'
      ],
      new.id::text
    );
  elsif new.status in ('shortlisted', 'hired', 'rejected') then
    for person in
      select new.applicant_user_id
      union
      select partner.member_user_id
      from public.job_application_team_members as partner
      where partner.application_id = new.id
    loop
      -- A block turns an application down as well. Nobody is told of a block.
      continue when private.bluedeck_are_apart(post.created_by, person);
      perform private.bluedeck_notify(
        person,
        'application_decided',
        new.id::text,
        '/portal/applications',
        post.facts || jsonb_build_object('status', new.status),
        null,
        null,
        post.id
      );
    end loop;
  else
    -- The employer took the decision back.
    perform private.bluedeck_forget_notifications(
      array['application_decided'], new.id::text
    );
  end if;
  return null;
end;
$function$;

create trigger job_applications_zzz_note
after insert or update of status on public.job_applications
for each row execute function private.bluedeck_note_application();

-- Whoever applies as a team applies for the partner as well.
create function private.bluedeck_note_application_partner()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  application record;
begin
  select
    sent.id,
    sent.applicant_user_id,
    sent.applicant_name_snapshot as name,
    job.id as job_post_id,
    coalesce(nullif(btrim(job.position), ''), job.title) as title,
    job.listing_number as number
  into application
  from public.job_applications as sent
  inner join public.job_posts as job on job.id = sent.job_post_id
  where sent.id = new.application_id
    and sent.status = 'submitted';
  if found then
    perform private.bluedeck_notify(
      new.member_user_id,
      'application_shared',
      application.id::text,
      '/portal/applications',
      jsonb_build_object(
        'name', application.name,
        'title', application.title,
        'number', application.number
      ),
      application.applicant_user_id,
      null,
      application.job_post_id
    );
  end if;
  return null;
end;
$function$;

create trigger job_application_team_members_note
after insert on public.job_application_team_members
for each row when (not new.is_primary)
execute function private.bluedeck_note_application_partner();

create function private.bluedeck_note_closed_job_post()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  facts jsonb := jsonb_build_object(
    'title', coalesce(nullif(btrim(new.position), ''), new.title),
    'number', new.listing_number
  );
  waiting record;
begin
  perform private.bluedeck_forget_notifications(
    array['job_ending', 'job_match'], new.id::text
  );
  if new.closure_reason in ('expired', 'removed') then
    perform private.bluedeck_notify(
      new.created_by,
      case new.closure_reason
        when 'expired' then 'job_ended' else 'job_removed'
      end,
      new.id::text,
      format('/hiring/jobs/%s', new.id),
      facts,
      null,
      null,
      new.id
    );
  end if;
  -- After an ordinary end the employer may still decide.
  if new.closure_reason <> 'expired' then
    for waiting in
      select application.id, application.applicant_user_id as person
      from public.job_applications as application
      where application.job_post_id = new.id
        and application.status in ('submitted', 'reviewing', 'shortlisted')
      union
      select application.id, partner.member_user_id
      from public.job_applications as application
      inner join public.job_application_team_members as partner
        on partner.application_id = application.id
      where application.job_post_id = new.id
        and application.status in ('submitted', 'reviewing', 'shortlisted')
    loop
      perform private.bluedeck_notify(
        waiting.person,
        'application_closed',
        waiting.id::text,
        '/portal/applications',
        facts,
        null,
        null,
        new.id
      );
    end loop;
  end if;
  return null;
end;
$function$;

create trigger job_posts_zz_note_closed
after update of status on public.job_posts
for each row when (new.status = 'closed' and old.status = 'published')
execute function private.bluedeck_note_closed_job_post();

create function private.bluedeck_note_extended_job_post()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.bluedeck_forget_notifications(
    array['job_ending'], new.id::text
  );
  return null;
end;
$function$;

-- Not "update of closes_at": another trigger moves that day, not the command.
create trigger job_posts_zz_note_extended
after update on public.job_posts
for each row when (new.closes_at is distinct from old.closes_at)
execute function private.bluedeck_note_extended_job_post();

create function private.bluedeck_note_published_job_post()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if exists (select 1 from private.bluedeck_job_alerts) then
    insert into private.bluedeck_unmatched_job_posts (job_post_id)
    values (new.id)
    on conflict (job_post_id) do nothing;
  end if;
  return null;
end;
$function$;

create trigger job_posts_zz_note_new
after insert on public.job_posts
for each row when (new.status = 'published')
execute function private.bluedeck_note_published_job_post();
create trigger job_posts_zz_note_published
after update of status on public.job_posts
for each row when (new.status = 'published' and old.status <> 'published')
execute function private.bluedeck_note_published_job_post();

-- Whom an invitation is for is written down when it is sent, or when the
-- invited person creates an account.
create function private.bluedeck_note_invited_person()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  invitation record;
begin
  if tg_op = 'UPDATE'
    and new.target_user_id is not distinct from old.target_user_id
  then
    return null;
  end if;
  select
    sent.id, sent.token, sent.yacht_id, sent.position, sent.invited_by,
    yacht.name as yacht_name
  into invitation
  from public.crew_invitations as sent
  inner join public.yachts as yacht on yacht.id = sent.yacht_id
  where sent.id = new.invitation_id
    and sent.status = 'pending'
    and sent.expires_at > statement_timestamp();
  if found then
    perform private.bluedeck_notify(
      new.target_user_id,
      'crew_invited',
      invitation.id::text,
      format('/invitations/%s', invitation.token),
      jsonb_build_object(
        'name', private.bluedeck_person_name(invitation.invited_by),
        'yacht', invitation.yacht_name,
        'position', invitation.position
      ),
      invitation.invited_by,
      invitation.yacht_id
    );
  end if;
  return null;
end;
$function$;

create trigger crew_invitation_targets_note
after insert or update of target_user_id on private.crew_invitation_targets
for each row execute function private.bluedeck_note_invited_person();

create function private.bluedeck_note_invitation()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  invited_user uuid;
begin
  select target.target_user_id
  into invited_user
  from private.crew_invitation_targets as target
  where target.invitation_id = new.id;

  if tg_op = 'INSERT' then
    -- Nobody with this address is on BlueDeck yet. They get one e-mail a day,
    -- however many yachts invite them. Only an invitation that replaces one
    -- this yacht took back brings its own link, up to three times.
    if new.status = 'pending'
      and new.identity_mode = 'email'
      and invited_user is null
      and exists (
        select 1
        from private.bluedeck_delivery_keys as keys
        where keys.mail_key is not null
      )
      and not exists (
        select 1
        from public.crew_invitations as other
        where lower(other.invited_email) = lower(new.invited_email)
          and other.id <> new.id
          and other.created_at > statement_timestamp() - interval '1 day'
          and (other.yacht_id <> new.yacht_id or other.status = 'pending')
      )
      and (
        select count(*)
        from public.crew_invitations as sent
        where lower(sent.invited_email) = lower(new.invited_email)
          and sent.created_at > statement_timestamp() - interval '1 day'
      ) <= 3
    then
      insert into private.bluedeck_deliveries (invitation_id)
      values (new.id);
    end if;
    return null;
  end if;
  if new.status is not distinct from old.status then
    return null;
  end if;

  perform private.bluedeck_forget_notifications(
    array['crew_invited'], new.id::text
  );
  -- A block declines an invitation as well. Nobody is told of a block.
  if new.status in ('accepted', 'declined')
    and not private.bluedeck_are_apart(new.invited_by, invited_user)
  then
    perform private.bluedeck_notify(
      new.invited_by,
      'invitation_answered',
      new.id::text,
      format('/yachts/%s/crew', new.yacht_id),
      jsonb_build_object(
        'answer', new.status,
        'name', private.bluedeck_person_name(invited_user),
        'yacht', (
          select yacht.name
          from public.yachts as yacht
          where yacht.id = new.yacht_id
        )
      ),
      invited_user,
      new.yacht_id
    );
  end if;
  return null;
end;
$function$;

-- After crew_invitation_10_sync_private_target, which finds the person.
create trigger crew_invitation_20_note
after insert or update of status on public.crew_invitations
for each row execute function private.bluedeck_note_invitation();

create function private.bluedeck_note_team()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'INSERT' then
    perform private.bluedeck_notify(
      new.recipient_user_id,
      'team_invited',
      new.id::text,
      '/dashboard',
      jsonb_build_object(
        'name', private.bluedeck_person_name(new.requester_user_id)
      ),
      new.requester_user_id
    );
    return null;
  end if;

  perform private.bluedeck_forget_notifications(
    array['team_invited', 'team_accepted'], old.id::text
  );
  if tg_op = 'UPDATE' and new.status = 'accepted' then
    perform private.bluedeck_notify(
      new.requester_user_id,
      'team_accepted',
      new.id::text,
      '/dashboard',
      jsonb_build_object(
        'name', private.bluedeck_person_name(new.recipient_user_id)
      ),
      new.recipient_user_id
    );
  end if;
  return null;
end;
$function$;

create trigger crew_team_relationships_note
after insert or update of status or delete on public.crew_team_relationships
for each row execute function private.bluedeck_note_team();

-- A place on board that ends: the other side is told.
alter function public.bluedeck_end_yacht_membership(uuid, uuid)
  set schema private;
alter function private.bluedeck_end_yacht_membership(uuid, uuid)
  rename to bluedeck_close_yacht_membership;

create function public.bluedeck_end_yacht_membership(
  p_actor_user_id uuid,
  p_membership_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  result jsonb := private.bluedeck_close_yacht_membership(
    p_actor_user_id, p_membership_id
  );
  place record;
begin
  if (result ->> 'ok')::boolean is not true then
    return result;
  end if;

  select
    membership.yacht_id,
    yacht.name as yacht_name,
    yacht.owner_id,
    profile.user_id as member_user_id
  into place
  from public.yacht_crew_memberships as membership
  inner join public.yachts as yacht on yacht.id = membership.yacht_id
  inner join public.crew_profiles as profile
    on profile.id = membership.crew_profile_id
  where membership.id = p_membership_id;

  if (result ->> 'left_by_member')::boolean then
    perform private.bluedeck_notify(
      place.owner_id,
      'crew_left',
      p_membership_id::text,
      format('/yachts/%s/crew', place.yacht_id),
      jsonb_build_object(
        'name', private.bluedeck_person_name(place.member_user_id),
        'yacht', place.yacht_name
      ),
      place.member_user_id,
      place.yacht_id
    );
  else
    perform private.bluedeck_notify(
      place.member_user_id,
      'crew_removed',
      p_membership_id::text,
      '/crew/tasks',
      jsonb_build_object('yacht', place.yacht_name),
      null,
      place.yacht_id
    );
  end if;
  return result;
end;
$function$;

-- Only the person a checklist is meant for can finish it, and only the
-- captain can send it back.
create function private.bluedeck_note_checklist()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  list public.yacht_checklists;
  board record;
  member_user uuid;
begin
  if tg_op = 'DELETE' then
    list := old;
  else
    list := new;
  end if;
  perform private.bluedeck_forget_notifications(
    array['checklist_assigned', 'checklist_returned', 'checklist_done'],
    list.id::text
  );
  -- A repeating checklist that comes back is part of the look at the day.
  if tg_op = 'DELETE'
    or (tg_op = 'INSERT' and list.recurring_from is not null)
  then
    return null;
  end if;

  select yacht.name, yacht.owner_id
  into board
  from public.yachts as yacht
  where yacht.id = list.yacht_id;
  select profile.user_id
  into member_user
  from public.crew_profiles as profile
  where profile.id = list.assigned_to;
  if member_user is null or member_user is not distinct from board.owner_id then
    return null;
  end if;

  -- Only somebody who is on board can open the checklist.
  if list.status = 'open'
    and private.bluedeck_has_active_checklist_assignee(
      list.yacht_id, list.assigned_to
    )
  then
    perform private.bluedeck_notify(
      member_user,
      case
        when tg_op = 'UPDATE' and old.status = 'completed'
        then 'checklist_returned'
        else 'checklist_assigned'
      end,
      list.id::text,
      format('/crew/tasks/%s', list.id),
      jsonb_build_object(
        'title', list.title, 'yacht', board.name, 'day', list.due_date
      ),
      null,
      list.yacht_id
    );
  elsif list.status = 'completed' then
    perform private.bluedeck_notify(
      board.owner_id,
      'checklist_done',
      list.id::text,
      format('/yachts/%s/checklists/%s', list.yacht_id, list.id),
      jsonb_build_object(
        'title', list.title,
        'yacht', board.name,
        'name', private.bluedeck_person_name(member_user)
      ),
      member_user,
      list.yacht_id
    );
  end if;
  return null;
end;
$function$;

create trigger yacht_checklists_note
after insert or delete on public.yacht_checklists
for each row execute function private.bluedeck_note_checklist();
create trigger yacht_checklists_note_change
after update of status, assigned_to on public.yacht_checklists
for each row when (
  old.status is distinct from new.status
  or old.assigned_to is distinct from new.assigned_to
)
execute function private.bluedeck_note_checklist();

create function private.bluedeck_note_message()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  reader uuid;
begin
  select membership.other_user_id
  into reader
  from private.bluedeck_conversation_members as membership
  where membership.conversation_id = new.conversation_id
    and membership.user_id = new.sender_user_id;
  if reader is not null then
    -- A round that is just on its way does not know this message yet.
    delete from private.bluedeck_deliveries as delivery
    where delivery.conversation_id = new.conversation_id
      and delivery.user_id = reader
      and delivery.device_id is not null;
    perform private.bluedeck_send_out(
      reader, 'messages', null, new.conversation_id, interval '1 hour'
    );
  end if;
  return null;
exception
  when others then
    raise warning 'A message was not announced: % %', sqlstate, sqlerrm;
    return null;
end;
$function$;

create trigger bluedeck_messages_note
after insert on private.bluedeck_messages
for each row execute function private.bluedeck_note_message();

-- A block removes what the blocked person was about. While both are still on
-- the same yacht, its captain goes on hearing about the work on board.
create function private.bluedeck_forget_blocked_person()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  delete from private.bluedeck_notifications as entry
  where entry.user_id = new.blocker_user_id
    and entry.about_user_id = new.blocked_user_id;
  delete from private.bluedeck_deliveries as delivery
  using private.bluedeck_conversation_members as membership
  where membership.user_id = new.blocker_user_id
    and membership.other_user_id = new.blocked_user_id
    and delivery.conversation_id = membership.conversation_id
    and delivery.user_id = new.blocker_user_id;
  return null;
end;
$function$;

create trigger bluedeck_member_blocks_forget
after insert on private.bluedeck_member_blocks
for each row when (new.known_from = 'person')
execute function private.bluedeck_forget_blocked_person();

create function private.bluedeck_note_hidden_profile()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'DELETE' then
    perform private.bluedeck_forget_notifications(
      array['profile_hidden'], old.crew_profile_id::text
    );
  else
    perform private.bluedeck_notify(
      (
        select profile.user_id
        from public.crew_profiles as profile
        where profile.id = new.crew_profile_id
      ),
      'profile_hidden', new.crew_profile_id::text, '/dashboard', '{}'::jsonb
    );
  end if;
  return null;
end;
$function$;

create trigger bluedeck_hidden_profiles_note
after insert or delete on private.bluedeck_hidden_profiles
for each row execute function private.bluedeck_note_hidden_profile();

-- One entry for everything that waits, not one for every single report.
create function private.bluedeck_note_for_administrators()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  administrator uuid;
begin
  for administrator in
    select account.id
    from auth.users as account
    where account.raw_app_meta_data -> 'bluedeck_admin' = 'true'::jsonb
      and account.deleted_at is null
  loop
    if tg_table_name = 'bluedeck_reports' then
      perform private.bluedeck_notify(
        administrator, 'report_received', 'open', '/admin/reports',
        '{}'::jsonb
      );
    else
      perform private.bluedeck_notify(
        administrator, 'support_message', 'open', '/admin/contact-messages',
        '{}'::jsonb
      );
    end if;
  end loop;
  return null;
end;
$function$;

create trigger bluedeck_reports_note
after insert on private.bluedeck_reports
for each row execute function private.bluedeck_note_for_administrators();
create trigger contact_messages_note
after insert on public.contact_messages
for each row execute function private.bluedeck_note_for_administrators();

-- A new date, or a document that is gone: the old reminder is wrong.
create function private.bluedeck_forget_expiry_reminder()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'DELETE' or new.expiry_date is distinct from old.expiry_date then
    perform private.bluedeck_forget_notifications(
      array['document_expiring'], old.id::text
    );
  end if;
  return null;
end;
$function$;

create trigger crew_documents_note_change
after update of expiry_date or delete on public.crew_documents
for each row execute function private.bluedeck_forget_expiry_reminder();
create trigger yacht_documents_note_change
after update of expiry_date or delete on public.yacht_documents
for each row execute function private.bluedeck_forget_expiry_reminder();

-- Once a day: what runs out.
create function private.bluedeck_note_what_is_due(
  p_today date default current_date
)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  item record;
  noted integer := 0;
begin
  -- Certificates and yacht documents: a month before, a week before, and on
  -- the day itself. A day on which this did not run is made up for.
  for item in
    with papers as (
      select
        document.id,
        profile.user_id,
        null::uuid as yacht_id,
        null::text as yacht_name,
        coalesce(
          nullif(btrim(document.document_type), ''),
          nullif(btrim(document.document_name), '')
        ) as name,
        document.expiry_date,
        '/profile'::text as link
      from public.crew_documents as document
      inner join public.crew_profiles as profile
        on profile.id = document.crew_profile_id
      where document.no_expiry is not true
        and document.expiry_date between p_today - 2 and p_today + 30
      union all
      select
        document.id,
        yacht.owner_id,
        yacht.id,
        yacht.name,
        document.title,
        document.expiry_date,
        format('/yachts/%s/documents', yacht.id)
      from public.yacht_documents as document
      inner join public.yachts as yacht on yacht.id = document.yacht_id
      where document.expiry_date between p_today - 2 and p_today + 30
    ),
    staged as (
      select
        papers.*,
        case
          when papers.expiry_date <= p_today then 'day'
          when papers.expiry_date <= p_today + 7 then 'week'
          else 'month'
        end as stage
      from papers
      where papers.user_id is not null
    )
    select staged.*
    from staged
    where not exists (
      select 1
      from private.bluedeck_notifications as entry
      where entry.user_id = staged.user_id
        and entry.kind = 'document_expiring'
        and entry.subject = staged.id::text
        and entry.facts ->> 'stage' = staged.stage
    )
  loop
    perform private.bluedeck_notify(
      item.user_id,
      'document_expiring',
      item.id::text,
      item.link,
      jsonb_build_object(
        'document', item.name,
        'yacht', item.yacht_name,
        'day', item.expiry_date,
        'stage', item.stage
      ),
      null,
      item.yacht_id
    );
    noted := noted + 1;
  end loop;

  for item in
    select
      job.id,
      job.created_by,
      coalesce(nullif(btrim(job.position), ''), job.title) as title,
      job.listing_number as number,
      job.closes_at
    from public.job_posts as job
    where job.status = 'published'
      and job.closes_at > statement_timestamp()
      and job.closes_at < statement_timestamp() + interval '3 days'
      and not exists (
        select 1
        from private.bluedeck_notifications as entry
        where entry.user_id = job.created_by
          and entry.kind = 'job_ending'
          and entry.subject = job.id::text
          and (entry.facts ->> 'ends')::timestamptz = job.closes_at
      )
  loop
    perform private.bluedeck_notify(
      item.created_by,
      'job_ending',
      item.id::text,
      format('/hiring/jobs/%s', item.id),
      jsonb_build_object(
        'title', item.title, 'number', item.number, 'ends', item.closes_at
      ),
      null,
      null,
      item.id
    );
    noted := noted + 1;
  end loop;

  return noted;
end;
$function$;

-- Every hour, for the places where the day on board begins: what has to be
-- done today. The captain wrote a repeating checklist in the time of the yacht.
create function private.bluedeck_note_checklists_of_today(
  p_now timestamptz default statement_timestamp()
)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  item record;
  noted integer := 0;
begin
  for item in
    select profile.user_id, count(*)::integer as waiting
    from public.yacht_checklists as list
    left join public.yacht_checklists as series
      on series.id = list.recurring_from
    cross join lateral (
      select coalesce(
        list.recurrence_time_zone, series.recurrence_time_zone,
        'Europe/Istanbul'
      ) as name
    ) as zone
    inner join public.crew_profiles as profile
      on profile.id = list.assigned_to
    inner join public.yachts as yacht on yacht.id = list.yacht_id
    where list.status = 'open'
      and list.due_date = (p_now at time zone zone.name)::date
      and (p_now at time zone zone.name)::time >= '08:00'
      -- One that was given out today has its own entry.
      and (
        list.recurring_from is not null
        or (list.created_at at time zone zone.name)::date < list.due_date
      )
      and profile.user_id <> yacht.owner_id
      and private.bluedeck_has_active_checklist_assignee(
        list.yacht_id, list.assigned_to
      )
      -- Nobody is told twice on the same day.
      and not exists (
        select 1
        from private.bluedeck_notifications as entry
        where entry.user_id = profile.user_id
          and entry.kind = 'checklists_due'
          and entry.created_at > p_now - interval '20 hours'
      )
    group by profile.user_id
  loop
    perform private.bluedeck_notify(
      item.user_id, 'checklists_due', 'today', '/crew/tasks',
      jsonb_build_object('count', item.waiting)
    );
    noted := noted + 1;
  end loop;
  return noted;
end;
$function$;

-- 8. What the site asks for --------------------------------------------------

-- The newest entries, or the ones before p_before_id.
create function public.bluedeck_list_notifications(
  p_user_id uuid,
  p_before_id bigint default null,
  p_limit integer default 30
)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'notifications', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', listed.id,
          'kind', listed.kind,
          'facts', listed.facts,
          'link', listed.link,
          'at', listed.created_at,
          'read', listed.read_at is not null
        )
        order by listed.id desc
      ) filter (where listed.place <= p_limit),
      '[]'::jsonb
    ),
    'more', count(*) > p_limit
  )
  from (
    select entry.*, row_number() over (order by entry.id desc) as place
    from private.bluedeck_notifications as entry
    where entry.user_id = p_user_id
      and (p_before_id is null or entry.id < p_before_id)
    order by entry.id desc
    limit p_limit + 1
  ) as listed;
$function$;

-- For the bell on every page. With the links a page knows which entries are
-- read as soon as it is open.
create function public.bluedeck_unread_overview(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'notifications', count(*),
    -- The newest are enough: older ones are opened from the list.
    'links', coalesce(
      jsonb_agg(distinct entry.link) filter (where entry.place <= 60),
      '[]'::jsonb
    ),
    'conversations', public.bluedeck_count_unread_conversations(p_user_id),
    'language', (
      select settings.language
      from private.bluedeck_notification_settings as settings
      where settings.user_id = p_user_id
    )
  )
  from (
    select unread.link, row_number() over (order by unread.id desc) as place
    from private.bluedeck_notifications as unread
    where unread.user_id = p_user_id
      and unread.read_at is null
  ) as entry;
$function$;

-- What leads to one page, or everything up to an entry.
create function public.bluedeck_mark_notifications_read(
  p_user_id uuid,
  p_link text default null,
  p_until_id bigint default null
)
returns void
language sql
security definer
set search_path to ''
as $function$
  update private.bluedeck_notifications as entry
  set read_at = statement_timestamp()
  where entry.user_id = p_user_id
    and entry.read_at is null
    and (entry.link = p_link or entry.id <= p_until_id);
$function$;

create function public.bluedeck_read_notification_settings(
  p_user_id uuid,
  p_session_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'topicsOff', coalesce(to_jsonb(settings.topics_off), '[]'::jsonb),
    'byEmail', coalesce(settings.by_email, true),
    -- Without a mail service there is nothing to switch on or off.
    'sendsEmail', keys.mail_key is not null,
    'onThisDevice', exists (
      select 1
      from private.bluedeck_push_devices as device
      where device.user_id = p_user_id
        and device.session_id = p_session_id
    ),
    'jobAlerts', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('id', alert.id, 'search', alert.search)
          order by alert.created_at, alert.id
        ),
        '[]'::jsonb
      )
      from private.bluedeck_job_alerts as alert
      where alert.user_id = p_user_id
    )
  )
  from private.bluedeck_delivery_keys as keys
  left join private.bluedeck_notification_settings as settings
    on settings.user_id = p_user_id;
$function$;

-- What is empty stays as it is.
create function public.bluedeck_save_notification_settings(
  p_user_id uuid,
  p_language text default null,
  p_topics_off text[] default null,
  p_by_email boolean default null
)
returns void
language sql
security definer
set search_path to ''
as $function$
  insert into private.bluedeck_notification_settings as settings (
    user_id, language, topics_off, by_email
  )
  values (
    p_user_id,
    p_language,
    coalesce(p_topics_off, '{}'),
    coalesce(p_by_email, true)
  )
  on conflict (user_id) do update
    set language = coalesce(p_language, settings.language),
        topics_off = coalesce(p_topics_off, settings.topics_off),
        by_email = coalesce(p_by_email, settings.by_email);
$function$;

create function public.bluedeck_read_delivery_keys()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'publicKey', keys.push_public_key,
    'privateKey', keys.push_private_key,
    'mailKey', keys.mail_key
  )
  from private.bluedeck_delivery_keys as keys;
$function$;

-- Only the first pair ever counts: the devices know BlueDeck by it.
create function public.bluedeck_save_push_keys(
  p_public_key text,
  p_private_key text
)
returns void
language sql
security definer
set search_path to ''
as $function$
  update private.bluedeck_delivery_keys as keys
  set push_public_key = p_public_key,
      push_private_key = p_private_key
  where keys.push_public_key is null;
$function$;

-- Empty: no more e-mails.
create function public.bluedeck_save_mail_key(
  p_admin_user_id uuid,
  p_key text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.bluedeck_require_administrator(p_admin_user_id);
  update private.bluedeck_delivery_keys as keys
  set mail_key = p_key
  where keys.only_row;
end;
$function$;

-- False when the session is over; the browser then has to sign in again.
create function public.bluedeck_register_push_device(
  p_user_id uuid,
  p_session_id uuid,
  p_address text,
  p_secrets jsonb,
  p_language text
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not exists (
    select 1
    from auth.sessions as account_session
    where account_session.id = p_session_id
      and account_session.user_id = p_user_id
  ) then
    return false;
  end if;

  -- A browser belongs to whoever signed in there last.
  delete from private.bluedeck_push_devices as device
  where device.address = p_address
    and device.session_id <> p_session_id;
  insert into private.bluedeck_push_devices (
    user_id, session_id, address, secrets, language
  )
  values (p_user_id, p_session_id, p_address, p_secrets, p_language)
  on conflict (session_id) do update
    set address = excluded.address,
        secrets = excluded.secrets,
        language = excluded.language,
        last_seen_at = statement_timestamp();
  delete from private.bluedeck_push_devices as device
  where device.id in (
    select older.id
    from private.bluedeck_push_devices as older
    where older.user_id = p_user_id
    order by older.last_seen_at desc, older.id
    offset 10
  );
  return true;
end;
$function$;

create function public.bluedeck_forget_push_device(
  p_user_id uuid,
  p_session_id uuid
)
returns void
language sql
security definer
set search_path to ''
as $function$
  delete from private.bluedeck_push_devices as device
  where device.user_id = p_user_id
    and device.session_id = p_session_id;
$function$;

create function public.bluedeck_save_job_alert(p_user_id uuid, p_search text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  alert_id uuid;
begin
  select alert.id
  into alert_id
  from private.bluedeck_job_alerts as alert
  where alert.user_id = p_user_id
    and alert.search = p_search;
  if not found then
    if (
      select count(*)
      from private.bluedeck_job_alerts as alert
      where alert.user_id = p_user_id
    ) >= 10 then
      return jsonb_build_object('ok', false, 'reason', 'too_many');
    end if;
    insert into private.bluedeck_job_alerts as alert (user_id, search)
    values (p_user_id, p_search)
    on conflict (user_id, search) do update set search = excluded.search
    returning alert.id into alert_id;
  end if;
  return jsonb_build_object('ok', true, 'id', alert_id);
end;
$function$;

create function public.bluedeck_delete_job_alert(
  p_user_id uuid,
  p_alert_id uuid
)
returns void
language sql
security definer
set search_path to ''
as $function$
  delete from private.bluedeck_job_alerts as alert
  where alert.user_id = p_user_id
    and alert.id = p_alert_id;
$function$;

-- Some of the posts that still have to be compared, and all searches.
create function public.bluedeck_unmatched_job_posts()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  with waiting as (
    select unmatched.job_post_id, unmatched.created_at
    from private.bluedeck_unmatched_job_posts as unmatched
    -- By then every clock agrees that the post is online.
    where unmatched.created_at < statement_timestamp() - interval '5 seconds'
    -- The newest first: one that cannot be read must not hold up the others.
    order by unmatched.created_at desc, unmatched.job_post_id
    limit 5
  )
  select jsonb_build_object(
    'jobPostIds', coalesce(
      jsonb_agg(waiting.job_post_id order by waiting.created_at desc),
      '[]'::jsonb
    ),
    'searches', case when count(*) = 0 then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'search', wanted.search, 'userIds', wanted.user_ids
      )), '[]'::jsonb)
      from (
        select alert.search, jsonb_agg(alert.user_id) as user_ids
        from private.bluedeck_job_alerts as alert
        group by alert.search
      ) as wanted
    ) end
  )
  from waiting;
$function$;

-- Tells everybody whose search a new post fits. Two rounds at the same time
-- tell nobody twice.
create function public.bluedeck_note_job_matches(
  p_job_post_id uuid,
  p_user_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  post record;
  person uuid;
  told integer := 0;
begin
  delete from private.bluedeck_unmatched_job_posts as unmatched
  where unmatched.job_post_id = p_job_post_id;
  if not found then
    return 0;
  end if;
  select
    job.id,
    coalesce(nullif(btrim(job.position), ''), job.title) as title,
    job.listing_number as number,
    job.location
  into post
  from public.job_posts as job
  where job.id = p_job_post_id;

  for person in
    select distinct wanted.user_id
    from unnest(p_user_ids) as wanted (user_id)
    where public.bluedeck_can_apply_to_job(wanted.user_id, p_job_post_id)
      and not exists (
        select 1
        from public.job_application_team_members as member
        where member.job_post_id = p_job_post_id
          and member.member_user_id = wanted.user_id
      )
  loop
    perform private.bluedeck_notify(
      person,
      'job_match',
      post.id::text,
      format('/jobs/%s', post.id),
      jsonb_build_object(
        'title', post.title, 'number', post.number, 'location', post.location
      ),
      null,
      null,
      post.id
    );
    told := told + 1;
  end loop;
  return told;
end;
$function$;

-- Read, answered or switched off in the meantime, or tried often enough.
create function private.bluedeck_delivery_is_over(
  p_delivery private.bluedeck_deliveries
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select p_delivery.attempts >= 5
    or (
      p_delivery.device_id is null
      and exists (
        select 1
        from private.bluedeck_delivery_keys as keys
        where keys.mail_key is null
      )
    )
    or (
      p_delivery.user_id is not null
      and not public.bluedeck_account_is_ready(p_delivery.user_id)
    )
    or exists (
      select 1
      from private.bluedeck_notification_settings as settings
      left join private.bluedeck_notifications as entry
        on entry.id = p_delivery.notification_id
      where settings.user_id = p_delivery.user_id
        and (
          (p_delivery.device_id is null and not settings.by_email)
          or case
            when p_delivery.conversation_id is not null then 'messages'
            else private.bluedeck_notification_topic(entry.kind)
          end = any (settings.topics_off)
        )
    )
    or (
      p_delivery.notification_id is not null
      and not exists (
        select 1
        from private.bluedeck_notifications as entry
        where entry.id = p_delivery.notification_id
          and entry.read_at is null
      )
    )
    or (
      p_delivery.conversation_id is not null
      and not exists (
        select 1
        from private.bluedeck_conversation_members as membership
        inner join private.bluedeck_messages as message
          on message.conversation_id = membership.conversation_id
         and message.id > membership.last_read_message_id
         and message.sender_user_id <> membership.user_id
        where membership.conversation_id = p_delivery.conversation_id
          and membership.user_id = p_delivery.user_id
      )
    )
    or (
      p_delivery.invitation_id is not null
      and not exists (
        select 1
        from public.crew_invitations as invitation
        where invitation.id = p_delivery.invitation_id
          and invitation.status = 'pending'
          and invitation.expires_at > statement_timestamp()
      )
    );
$function$;

-- Hands the site what has to go out now. What the site does not finish comes
-- again, later each time.
create function public.bluedeck_take_deliveries(p_limit integer)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  chosen bigint[];
  taken jsonb;
begin
  -- One round after the other: nothing goes out twice.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('bluedeck-deliveries', 0)
  );

  loop
    select array_agg(due.id)
    into chosen
    from (
      select delivery.id
      from private.bluedeck_deliveries as delivery
      where delivery.due_at <= statement_timestamp()
      order by delivery.due_at, delivery.id
      limit p_limit
      for update skip locked
    ) as due;
    if chosen is null then
      return '[]'::jsonb;
    end if;
    delete from private.bluedeck_deliveries as delivery
    where delivery.id = any (chosen)
      and private.bluedeck_delivery_is_over(delivery);
    select array_agg(delivery.id)
    into chosen
    from private.bluedeck_deliveries as delivery
    where delivery.id = any (chosen);
    exit when chosen is not null;
  end loop;

  -- One e-mail tells everything that waits for this person.
  select chosen || coalesce(array_agg(more.id), '{}')
  into chosen
  from (
    select delivery.id
    from private.bluedeck_deliveries as delivery
    where delivery.device_id is null
      and delivery.attempts = 0
      and delivery.due_at > statement_timestamp()
      and delivery.user_id in (
        select ready.user_id
        from private.bluedeck_deliveries as ready
        where ready.id = any (chosen)
          and ready.device_id is null
      )
      and not private.bluedeck_delivery_is_over(delivery)
    for update skip locked
  ) as more;

  with claimed as (
    update private.bluedeck_deliveries as delivery
    set attempts = delivery.attempts + 1,
        due_at = statement_timestamp()
          + interval '2 minutes' * power(4, delivery.attempts)
    where delivery.id = any (chosen)
    returning
      delivery.id, delivery.user_id, delivery.device_id,
      delivery.notification_id, delivery.conversation_id,
      delivery.invitation_id
  )
  select jsonb_agg(jsonb_build_object(
    'id', claimed.id,
    'userId', claimed.user_id,
    'device', case when device.id is not null then jsonb_build_object(
      'id', device.id, 'address', device.address, 'secrets', device.secrets
    ) end,
    'email', case
      when claimed.device_id is null
        then coalesce(account.email, invitation.invited_email)
    end,
    'language', coalesce(device.language, settings.language, 'en'),
    'unread', case when device.id is not null then (
      select count(*)
      from private.bluedeck_notifications as waiting
      where waiting.user_id = claimed.user_id
        and waiting.read_at is null
    ) + public.bluedeck_count_unread_conversations(claimed.user_id) end,
    'notification', case when entry.id is not null then jsonb_build_object(
      'kind', entry.kind,
      'subject', entry.subject,
      'facts', entry.facts,
      'link', entry.link
    ) end,
    'conversation', conversation.facts,
    'invitation', case when invitation.id is not null then jsonb_build_object(
      'name', left(private.bluedeck_person_name(invitation.invited_by), 120),
      'yacht', left(yacht.name, 120),
      'position', left(invitation.position, 120),
      'link', format('/invitations/%s', invitation.token)
    ) end
  ) order by claimed.id)
  into taken
  from claimed
  left join private.bluedeck_push_devices as device
    on device.id = claimed.device_id
  left join auth.users as account
    on account.id = claimed.user_id
  left join private.bluedeck_notifications as entry
    on entry.id = claimed.notification_id
  left join public.crew_invitations as invitation
    on invitation.id = claimed.invitation_id
  left join public.yachts as yacht
    on yacht.id = invitation.yacht_id
  -- Somebody without an account is written to in the language of the captain.
  left join private.bluedeck_notification_settings as settings
    on settings.user_id = coalesce(claimed.user_id, invitation.invited_by)
  left join lateral (
    select jsonb_build_object(
      'id', membership.conversation_id,
      'name', private.bluedeck_person_name(membership.other_user_id),
      'count', count(*),
      'text', left(
        (array_agg(message.body order by message.id desc))[1], 300
      )
    ) as facts
    from private.bluedeck_conversation_members as membership
    inner join private.bluedeck_messages as message
      on message.conversation_id = membership.conversation_id
     and message.id > membership.last_read_message_id
     and message.sender_user_id <> membership.user_id
    where membership.conversation_id = claimed.conversation_id
      and membership.user_id = claimed.user_id
    group by membership.conversation_id, membership.other_user_id
  ) as conversation on true;
  return taken;
end;
$function$;

create function public.bluedeck_finish_deliveries(
  p_delivered bigint[],
  p_lost_devices uuid[]
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  people uuid[];
  written_to uuid[];
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('bluedeck-deliveries', 0)
  );
  -- Whoever is leaving BlueDeck takes everything along. Never wait for that:
  -- the end of the account may be waiting for these rows.
  select array_agg(present.id)
  into people
  from (
    select account.id
    from auth.users as account
    where account.id in (
      select delivery.user_id
      from private.bluedeck_deliveries as delivery
      where delivery.id = any (p_delivered)
      union
      select device.user_id
      from private.bluedeck_push_devices as device
      where device.id = any (p_lost_devices)
    )
    order by account.id
    for key share skip locked
  ) as present;

  delete from private.bluedeck_push_devices as device
  where device.id in (
    select lost.id
    from private.bluedeck_push_devices as lost
    where lost.id = any (p_lost_devices)
      and lost.user_id = any (people)
    for update skip locked
  );
  with delivered as (
    delete from private.bluedeck_deliveries as delivery
    where delivery.id in (
      select done.id
      from private.bluedeck_deliveries as done
      where done.id = any (p_delivered)
        and (done.user_id is null or done.user_id = any (people))
      for update skip locked
    )
    returning delivery.user_id, delivery.device_id
  ),
  noted as (
    insert into private.bluedeck_notification_settings as settings (
      user_id, emailed_at
    )
    select distinct delivered.user_id, statement_timestamp()
    from delivered
    where delivered.device_id is null
      and delivered.user_id is not null
    on conflict (user_id) do update set emailed_at = excluded.emailed_at
    returning settings.user_id
  )
  select array_agg(noted.user_id) into written_to from noted;
  -- What came up while that e-mail was on its way waits for the next one.
  update private.bluedeck_deliveries as delivery
  set due_at = statement_timestamp() + interval '3 hours'
  where delivery.id in (
    select waiting.id
    from private.bluedeck_deliveries as waiting
    where waiting.user_id = any (written_to)
      and waiting.device_id is null
      and waiting.attempts = 0
      and waiting.due_at < statement_timestamp() + interval '3 hours'
    for update skip locked
  );
end;
$function$;

create function public.bluedeck_is_wake_key(p_key text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from private.bluedeck_delivery_keys as keys
    where keys.wake_key = p_key
  );
$function$;

-- 9. The data copy, the nightly job and the rounds of delivery ---------------

create or replace function public.bluedeck_export_account(p_user_id uuid)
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
      ),
      'notifications', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'kind', entry.kind,
          'facts', entry.facts,
          'at', entry.created_at,
          'readAt', entry.read_at
        ) order by entry.id desc), '[]'::jsonb)
        from private.bluedeck_notifications as entry
        where entry.user_id = p_user_id
      ),
      'notificationSettings', (
        select jsonb_build_object(
          'language', settings.language,
          'topicsOff', settings.topics_off,
          'byEmail', settings.by_email
        )
        from private.bluedeck_notification_settings as settings
        where settings.user_id = p_user_id
      ),
      'devices', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'language', device.language,
          'since', device.created_at,
          'lastSeenAt', device.last_seen_at
        ) order by device.created_at), '[]'::jsonb)
        from private.bluedeck_push_devices as device
        where device.user_id = p_user_id
      ),
      'jobAlerts', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'search', alert.search,
          'since', alert.created_at
        ) order by alert.created_at), '[]'::jsonb)
        from private.bluedeck_job_alerts as alert
        where alert.user_id = p_user_id
      )
    );
$function$;

create function private.bluedeck_purge_notifications()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  purged integer;
begin
  delete from private.bluedeck_notifications as entry
  where entry.created_at < statement_timestamp() - interval '90 days';
  get diagnostics purged = row_count;
  delete from private.bluedeck_deliveries as delivery
  where delivery.created_at < statement_timestamp() - interval '3 days';
  delete from private.bluedeck_push_devices as device
  where device.last_seen_at < statement_timestamp() - interval '180 days';
  delete from private.bluedeck_unmatched_job_posts as unmatched
  where unmatched.created_at < statement_timestamp() - interval '2 days';
  -- The rounds of delivery leave a line every minute.
  delete from cron.job_run_details as run
  where coalesce(run.end_time, run.start_time)
    < statement_timestamp() - interval '7 days';
  return purged;
end;
$function$;

create or replace function private.bluedeck_run_retention_database_phase(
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
      private.bluedeck_purge_conversations_and_reports(),
      'purgedNotifications',
      private.bluedeck_purge_notifications()
    );
$function$;

-- The site delivers right after whatever a member did there. This asks it for
-- everything else: what the database notes by itself, what comes later, and
-- what did not arrive the first time.
do $extension$
begin
  if exists (
    select 1 from pg_available_extensions where name = 'pg_net'
  ) then
    create extension if not exists pg_net with schema extensions;
  end if;
end;
$extension$;

create function private.bluedeck_wake_deliveries()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  keys record;
begin
  if to_regnamespace('net') is null
    or not exists (
      select 1
      from private.bluedeck_deliveries as delivery
      where delivery.due_at <= statement_timestamp()
      union all
      select 1
      from private.bluedeck_unmatched_job_posts
    )
  then
    return;
  end if;
  select delivery_keys.wake_address, delivery_keys.wake_key
  into keys
  from private.bluedeck_delivery_keys as delivery_keys;
  perform net.http_post(
    url := keys.wake_address,
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || keys.wake_key
    ),
    timeout_milliseconds := 30000
  );
end;
$function$;

do $schedule$
declare
  job record;
begin
  if to_regclass('cron.job') is null then
    raise exception using
      errcode = '0A000',
      message = 'pg_cron is required for the deliveries.';
  end if;
  for job in
    select *
    from (
      values
        (
          'bluedeck-deliveries',
          '* * * * *',
          'select private.bluedeck_wake_deliveries();'
        ),
        -- Eight in the morning in Turkey.
        (
          'bluedeck-note-what-is-due',
          '0 5 * * *',
          'select private.bluedeck_note_what_is_due();'
        ),
        -- After bluedeck-renew-recurring-checklists.
        (
          'bluedeck-note-checklists-of-today',
          '10 * * * *',
          'select private.bluedeck_note_checklists_of_today();'
        )
    ) as wanted (name, schedule, command)
  loop
    perform cron.unschedule(planned.jobid)
    from cron.job as planned
    where planned.jobname = job.name;
    perform cron.schedule(job.name, job.schedule, job.command);
  end loop;
end;
$schedule$;

-- Rights: every answer goes through the server ------------------------------

revoke all on function
  private.bluedeck_notification_topic(text),
  private.bluedeck_send_out(uuid, text, bigint, uuid, interval),
  private.bluedeck_notify(uuid, text, text, text, jsonb, uuid, uuid, uuid),
  private.bluedeck_forget_notifications(text[], text),
  private.bluedeck_note_application(),
  private.bluedeck_note_application_partner(),
  private.bluedeck_note_closed_job_post(),
  private.bluedeck_note_extended_job_post(),
  private.bluedeck_note_published_job_post(),
  private.bluedeck_note_invited_person(),
  private.bluedeck_note_invitation(),
  private.bluedeck_note_team(),
  private.bluedeck_close_yacht_membership(uuid, uuid),
  private.bluedeck_note_checklist(),
  private.bluedeck_note_message(),
  private.bluedeck_forget_blocked_person(),
  private.bluedeck_note_hidden_profile(),
  private.bluedeck_note_for_administrators(),
  private.bluedeck_forget_expiry_reminder(),
  private.bluedeck_note_what_is_due(date),
  private.bluedeck_note_checklists_of_today(timestamptz),
  private.bluedeck_delivery_is_over(private.bluedeck_deliveries),
  private.bluedeck_purge_notifications(),
  private.bluedeck_wake_deliveries()
  from public, anon, authenticated, service_role;

revoke all on function
  public.bluedeck_end_yacht_membership(uuid, uuid),
  public.bluedeck_list_notifications(uuid, bigint, integer),
  public.bluedeck_unread_overview(uuid),
  public.bluedeck_mark_notifications_read(uuid, text, bigint),
  public.bluedeck_read_notification_settings(uuid, uuid),
  public.bluedeck_save_notification_settings(uuid, text, text[], boolean),
  public.bluedeck_read_delivery_keys(),
  public.bluedeck_save_push_keys(text, text),
  public.bluedeck_save_mail_key(uuid, text),
  public.bluedeck_register_push_device(uuid, uuid, text, jsonb, text),
  public.bluedeck_forget_push_device(uuid, uuid),
  public.bluedeck_save_job_alert(uuid, text),
  public.bluedeck_delete_job_alert(uuid, uuid),
  public.bluedeck_unmatched_job_posts(),
  public.bluedeck_note_job_matches(uuid, uuid[]),
  public.bluedeck_take_deliveries(integer),
  public.bluedeck_finish_deliveries(bigint[], uuid[]),
  public.bluedeck_is_wake_key(text)
  from public, anon, authenticated;
grant execute on function
  public.bluedeck_end_yacht_membership(uuid, uuid),
  public.bluedeck_list_notifications(uuid, bigint, integer),
  public.bluedeck_unread_overview(uuid),
  public.bluedeck_mark_notifications_read(uuid, text, bigint),
  public.bluedeck_read_notification_settings(uuid, uuid),
  public.bluedeck_save_notification_settings(uuid, text, text[], boolean),
  public.bluedeck_read_delivery_keys(),
  public.bluedeck_save_push_keys(text, text),
  public.bluedeck_save_mail_key(uuid, text),
  public.bluedeck_register_push_device(uuid, uuid, text, jsonb, text),
  public.bluedeck_forget_push_device(uuid, uuid),
  public.bluedeck_save_job_alert(uuid, text),
  public.bluedeck_delete_job_alert(uuid, uuid),
  public.bluedeck_unmatched_job_posts(),
  public.bluedeck_note_job_matches(uuid, uuid[]),
  public.bluedeck_take_deliveries(integer),
  public.bluedeck_finish_deliveries(bigint[], uuid[]),
  public.bluedeck_is_wake_key(text)
  to service_role;

commit;
