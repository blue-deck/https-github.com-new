-- One place for everybody on board: the captain who added a yacht and the crew
-- open the same yacht. The first thing they share is the list of defects and
-- work.
--
-- 1. Who somebody is on a yacht, and which yachts an account opens.
-- 2. Defects and work, what was written about them, and their photos.
-- 3. A place for these photos. Only the server stores files there.
-- 4. Who is told what.
-- 5. The copy of the own data, and leaving a yacht.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2027-01-07', true);

-- 1. Who somebody is on a yacht ---------------------------------------------

create function private.bluedeck_place_on_yacht(p_user_id uuid, p_yacht_id uuid)
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select case
    when yacht.owner_id = p_user_id then 'captain'
    when exists (
      select 1
      from public.yacht_crew_memberships as membership
      inner join public.crew_profiles as profile
        on profile.id = membership.crew_profile_id
      where membership.yacht_id = yacht.id
        and membership.status = 'active'
        and profile.user_id = p_user_id
    ) then 'crew'
  end
  from public.yachts as yacht
  where yacht.id = p_yacht_id;
$function$;

-- Whether something on this yacht can be given to this person.
create function private.bluedeck_is_on_board(p_yacht_id uuid, p_crew_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from public.crew_profiles as profile
    where profile.id = p_crew_profile_id
      and private.bluedeck_place_on_yacht(profile.user_id, p_yacht_id)
        is not null
  );
$function$;

-- One yacht for whoever is on board, and what this person is there.
create function public.bluedeck_open_yacht(p_user_id uuid, p_yacht_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'yacht', jsonb_build_object(
      'id', yacht.id,
      'owner_id', yacht.owner_id,
      'name', yacht.name,
      'yacht_type', yacht.yacht_type,
      'model', yacht.model,
      'crew_size', yacht.crew_size,
      'flag', yacht.flag,
      'photo_path', yacht.photo_path
    ),
    'place', case when yacht.owner_id = p_user_id then 'captain' else 'crew' end,
    'profileId', profile.id,
    'membership', case when membership.id is not null then jsonb_build_object(
      'id', membership.id,
      'position', coalesce(membership.position, ''),
      'department', coalesce(membership.department, ''),
      'since', coalesce(membership.start_date, membership.created_at::date)
    ) end
  )
  from public.yachts as yacht
  left join public.crew_profiles as profile on profile.user_id = p_user_id
  left join public.yacht_crew_memberships as membership
    on membership.yacht_id = yacht.id
   and membership.crew_profile_id = profile.id
   and membership.status = 'active'
  where yacht.id = p_yacht_id
    and (yacht.owner_id = p_user_id or membership.id is not null);
$function$;

create or replace function private.bluedeck_account_overview(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'role', base.role,
    'position', coalesce(
      nullif(btrim(crew.current_position), ''),
      nullif(btrim(crew.current_positions[1]), ''),
      ''
    ),
    'name', private.bluedeck_person_name(account.id),
    'photo', coalesce(nullif(btrim(crew.profile_photo_url), ''), ''),
    'profileId', crew.id,
    'crewId', coalesce(crew.public_crew_id, ''),
    -- Only the own blocks: that somebody blocked this member is not told.
    'blocksPeople', exists (
      select 1
      from private.bluedeck_member_blocks as block
      where block.blocker_user_id = account.id
    ),
    -- The yachts this account opens: its own, and those it works on.
    'yachts', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('id', place.id, 'name', place.name)
          order by place.own desc, place.name, place.id
        ),
        '[]'::jsonb
      )
      from (
        select yacht.id, yacht.name, yacht.owner_id = account.id as own
        from public.yachts as yacht
        where yacht.owner_id = account.id
          or exists (
            select 1
            from public.yacht_crew_memberships as membership
            where membership.yacht_id = yacht.id
              and membership.crew_profile_id = crew.id
              and membership.status = 'active'
          )
        limit 60
      ) as place
    ),
    'complete', base.id is not null and crew.id is not null
  )
  from auth.users as account
  left join public.profiles as base
    on base.id = account.id
  left join public.crew_profiles as crew
    on crew.user_id = account.id
  where account.id = p_user_id
    and account.deleted_at is null;
$function$;
-- 2. Defects and work --------------------------------------------------------

create table public.yacht_work_orders (
  id uuid primary key,
  yacht_id uuid not null references public.yachts (id) on delete cascade,
  -- What people on board call it: 1, 2, 3 and so on for each yacht.
  number integer not null check (number > 0),
  kind text not null check (kind in ('defect', 'work')),
  title text not null check (
    btrim(title) <> '' and char_length(title) <= 160
  ),
  details text not null default '' check (char_length(details) <= 4000),
  department text not null default '' check (char_length(department) <= 40),
  place text not null default '' check (char_length(place) <= 80),
  priority text not null default 'normal' check (
    priority in ('normal', 'high', 'urgent')
  ),
  status text not null default 'open' check (
    status in ('open', 'doing', 'waiting', 'done')
  ),
  assigned_to uuid references public.crew_profiles (id) on delete set null,
  due_date date,
  -- What was done about it.
  outcome text not null default '' check (char_length(outcome) <= 2000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default statement_timestamp(),
  done_by uuid references auth.users (id) on delete set null,
  done_at timestamptz,
  unique (yacht_id, number),
  check ((status = 'done') = (done_at is not null))
);
create index yacht_work_orders_open_idx
on public.yacht_work_orders (yacht_id) where status <> 'done';
create index yacht_work_orders_done_idx
on public.yacht_work_orders (yacht_id, done_at desc) where status = 'done';
create index yacht_work_orders_assigned_to_idx
on public.yacht_work_orders (assigned_to) where assigned_to is not null;
create index yacht_work_orders_created_by_idx
on public.yacht_work_orders (created_by) where created_by is not null;
create index yacht_work_orders_changed_by_idx
on public.yacht_work_orders (changed_by) where changed_by is not null;
create index yacht_work_orders_done_by_idx
on public.yacht_work_orders (done_by) where done_by is not null;

-- What was written about a defect or work, and how it went on.
create table public.yacht_work_notes (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null
    references public.yacht_work_orders (id) on delete cascade,
  kind text not null default 'note' check (
    kind in ('note', 'status', 'priority', 'person', 'due')
  ),
  body text not null default '' check (char_length(body) <= 2000),
  -- What it was before and what it is now; a person as a crew profile.
  facts jsonb not null default '{}' check (octet_length(facts::text) <= 2000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  check (kind <> 'note' or btrim(body) <> '')
);
create index yacht_work_notes_work_order_id_idx
on public.yacht_work_notes (work_order_id, created_at);
create index yacht_work_notes_created_by_idx
on public.yacht_work_notes (created_by) where created_by is not null;

-- Photos of what is written down about a yacht.
create table public.yacht_record_photos (
  id uuid primary key,
  yacht_id uuid not null references public.yachts (id) on delete cascade,
  work_order_id uuid not null
    references public.yacht_work_orders (id) on delete cascade,
  -- How it was found, or how it looks after the work.
  stage text not null default 'before' check (stage in ('before', 'after')),
  path text not null unique,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  check (path = yacht_id::text || '/' || id::text || '.webp')
);
create index yacht_record_photos_yacht_id_idx
on public.yacht_record_photos (yacht_id);
create index yacht_record_photos_work_order_id_idx
on public.yacht_record_photos (work_order_id, created_at);
create index yacht_record_photos_added_by_idx
on public.yacht_record_photos (added_by) where added_by is not null;

-- The last number given out on a yacht. No number is ever given out twice.
create table private.bluedeck_yacht_numbers (
  yacht_id uuid primary key references public.yachts (id) on delete cascade,
  work_order integer not null default 0
);

alter table public.yacht_work_orders enable row level security;
alter table public.yacht_work_notes enable row level security;
alter table public.yacht_record_photos enable row level security;
alter table private.bluedeck_yacht_numbers enable row level security;
revoke all on table
  public.yacht_work_orders, public.yacht_work_notes,
  public.yacht_record_photos
from public, anon, authenticated;
-- The server reads; everything is changed through the functions below.
revoke insert, update, delete, truncate, references, trigger on table
  public.yacht_work_orders, public.yacht_work_notes,
  public.yacht_record_photos
from service_role;
grant select on table
  public.yacht_work_orders, public.yacht_work_notes,
  public.yacht_record_photos
to service_role;

create trigger yacht_work_orders_words
before insert or update on public.yacht_work_orders
for each row execute function private.bluedeck_refuse_objectionable_text(
  'title', 'details', 'place', 'outcome'
);
create trigger yacht_work_notes_words
before insert or update on public.yacht_work_notes
for each row execute function private.bluedeck_refuse_objectionable_text(
  'body'
);

create function public.bluedeck_add_work_order(p_user_id uuid, p_yacht_id uuid, p_id uuid, p_work jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  board text := private.bluedeck_place_on_yacht(p_user_id, p_yacht_id);
  person uuid := (p_work ->> 'assigned_to')::uuid;
  earlier public.yacht_work_orders;
  next_number integer;
begin
  if board is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('bluedeck:work:' || p_yacht_id::text, 0)
  );
  -- Sent once more after a lost answer it is the same entry.
  select work.*
  into earlier
  from public.yacht_work_orders as work
  where work.id = p_id;
  if found then
    return case
      when earlier.yacht_id = p_yacht_id and earlier.created_by = p_user_id
      then jsonb_build_object('ok', true, 'number', earlier.number)
      else jsonb_build_object('ok', false, 'reason', 'not_found')
    end;
  end if;
  if (
    select count(*)
    from public.yacht_work_orders as work
    where work.yacht_id = p_yacht_id
  ) >= 10000 then
    return jsonb_build_object('ok', false, 'reason', 'limit');
  end if;

  if person is not null then
    -- The crew takes work on; the captain also gives it out.
    if board <> 'captain' and not exists (
      select 1
      from public.crew_profiles as profile
      where profile.id = person
        and profile.user_id = p_user_id
    ) then
      return jsonb_build_object('ok', false, 'reason', 'not_allowed');
    end if;
    if not private.bluedeck_is_on_board(p_yacht_id, person) then
      return jsonb_build_object('ok', false, 'reason', 'person_left');
    end if;
  end if;

  insert into private.bluedeck_yacht_numbers as given (yacht_id, work_order)
  values (p_yacht_id, 1)
  on conflict (yacht_id) do update set work_order = given.work_order + 1
  returning given.work_order into next_number;

  insert into public.yacht_work_orders (
    id, yacht_id, number, kind, title, details, department, place, priority,
    assigned_to, due_date, created_by, changed_by
  )
  values (
    p_id,
    p_yacht_id,
    next_number,
    p_work ->> 'kind',
    btrim(p_work ->> 'title'),
    btrim(coalesce(p_work ->> 'details', '')),
    btrim(coalesce(p_work ->> 'department', '')),
    btrim(coalesce(p_work ->> 'place', '')),
    coalesce(p_work ->> 'priority', 'normal'),
    person,
    (p_work ->> 'due_date')::date,
    p_user_id,
    p_user_id
  );
  return jsonb_build_object('ok', true, 'number', next_number);
end;
$function$;

-- Everybody on board says how far the work is, and takes on what nobody does.
-- What was written belongs to its writer and to the captain.
create function public.bluedeck_change_work_order(p_user_id uuid, p_id uuid, p_change jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  before public.yacht_work_orders;
  after public.yacht_work_orders;
  board text;
  own_profile_id uuid;
begin
  select work.*
  into before
  from public.yacht_work_orders as work
  where work.id = p_id
  for update;
  board := private.bluedeck_place_on_yacht(p_user_id, before.yacht_id);
  if board is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if board <> 'captain'
    and before.created_by is distinct from p_user_id
    and p_change - array['status', 'outcome', 'assigned_to'] <> '{}'
  then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;

  after := jsonb_populate_record(before, p_change);
  if after.assigned_to is distinct from before.assigned_to then
    select profile.id
    into own_profile_id
    from public.crew_profiles as profile
    where profile.user_id = p_user_id;
    if board <> 'captain' and not coalesce(
      (before.assigned_to is null and after.assigned_to = own_profile_id)
        or (after.assigned_to is null and before.assigned_to = own_profile_id),
      false
    ) then
      return jsonb_build_object('ok', false, 'reason', 'not_allowed');
    end if;
    if after.assigned_to is not null
      and not private.bluedeck_is_on_board(before.yacht_id, after.assigned_to)
    then
      return jsonb_build_object('ok', false, 'reason', 'person_left');
    end if;
  end if;

  update public.yacht_work_orders as work
  set kind = after.kind,
      title = btrim(after.title),
      details = btrim(after.details),
      department = btrim(after.department),
      place = btrim(after.place),
      priority = after.priority,
      status = after.status,
      assigned_to = after.assigned_to,
      due_date = after.due_date,
      outcome = case
        when after.status = 'done' then btrim(after.outcome) else ''
      end,
      done_at = case
        when after.status = 'done'
        then coalesce(before.done_at, statement_timestamp())
      end,
      done_by = case
        when before.status = 'done' and after.status = 'done'
        then before.done_by
        when after.status = 'done' then p_user_id
      end,
      changed_by = p_user_id,
      changed_at = statement_timestamp()
  where work.id = before.id
  returning work.* into after;

  -- How it went on stays readable, also when it is opened again.
  insert into public.yacht_work_notes (
    work_order_id, kind, body, facts, created_by
  )
  select after.id, step.kind, step.body, step.facts, p_user_id
  from (
    values
      (
        'person', '',
        jsonb_build_object('from', before.assigned_to, 'to', after.assigned_to),
        after.assigned_to is distinct from before.assigned_to
      ),
      (
        'priority', '',
        jsonb_build_object('from', before.priority, 'to', after.priority),
        after.priority <> before.priority
      ),
      (
        'due', '',
        jsonb_build_object('from', before.due_date, 'to', after.due_date),
        after.due_date is distinct from before.due_date
      ),
      (
        'status', after.outcome,
        jsonb_build_object('from', before.status, 'to', after.status),
        after.status <> before.status
      )
  ) as step(kind, body, facts, happened)
  where step.happened;
  return jsonb_build_object('ok', true);
end;
$function$;

create function public.bluedeck_write_work_note(p_user_id uuid, p_id uuid, p_note_id uuid, p_text text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  work public.yacht_work_orders;
begin
  select entry.*
  into work
  from public.yacht_work_orders as entry
  where entry.id = p_id
  for update;
  if private.bluedeck_place_on_yacht(p_user_id, work.yacht_id) is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if (
    select count(*)
    from public.yacht_work_notes as note
    where note.work_order_id = work.id
  ) >= 500 then
    return jsonb_build_object('ok', false, 'reason', 'limit');
  end if;
  insert into public.yacht_work_notes (id, work_order_id, body, created_by)
  values (p_note_id, work.id, btrim(p_text), p_user_id)
  on conflict (id) do nothing;
  return jsonb_build_object('ok', true);
end;
$function$;

-- The captain, or whoever wrote it down.
create function public.bluedeck_delete_work_order(p_user_id uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  work public.yacht_work_orders;
  board text;
begin
  select entry.*
  into work
  from public.yacht_work_orders as entry
  where entry.id = p_id
  for update;
  board := private.bluedeck_place_on_yacht(p_user_id, work.yacht_id);
  if board is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if board <> 'captain' and work.created_by is distinct from p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  delete from public.yacht_work_orders where id = work.id;
  return jsonb_build_object('ok', true);
end;
$function$;

-- 3. Photos of the records ---------------------------------------------------

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'yacht-records', 'yacht-records', false, 4194304, array['image/webp']
)
on conflict (id) do nothing;

-- The server has stored the file before; here it gets its place.
create function public.bluedeck_add_record_photo(p_user_id uuid, p_id uuid, p_work_order_id uuid, p_stage text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  work public.yacht_work_orders;
  stored_path text;
begin
  select entry.*
  into work
  from public.yacht_work_orders as entry
  where entry.id = p_work_order_id
  for update;
  if private.bluedeck_place_on_yacht(p_user_id, work.yacht_id) is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  -- Sent once more after a lost answer it is the same photo.
  if exists (
    select 1
    from public.yacht_record_photos as photo
    where photo.id = p_id
      and photo.work_order_id = work.id
  ) then
    return jsonb_build_object('ok', true);
  end if;
  if (
    select count(*)
    from public.yacht_record_photos as photo
    where photo.work_order_id = work.id
  ) >= 12 then
    return jsonb_build_object('ok', false, 'reason', 'limit');
  end if;
  stored_path := work.yacht_id::text || '/' || p_id::text || '.webp';
  if not exists (
    select 1
    from storage.objects as stored
    where stored.bucket_id = 'yacht-records'
      and stored.name = stored_path
  ) then
    return jsonb_build_object('ok', false, 'reason', 'file_missing');
  end if;
  insert into public.yacht_record_photos (
    id, yacht_id, work_order_id, stage, path, added_by
  )
  values (p_id, work.yacht_id, work.id, p_stage, stored_path, p_user_id);
  return jsonb_build_object('ok', true);
end;
$function$;

-- The captain, or whoever added it.
create function public.bluedeck_delete_record_photo(p_user_id uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  photo public.yacht_record_photos;
  board text;
begin
  select entry.*
  into photo
  from public.yacht_record_photos as entry
  where entry.id = p_id
  for update;
  board := private.bluedeck_place_on_yacht(p_user_id, photo.yacht_id);
  if board is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if board <> 'captain' and photo.added_by is distinct from p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  delete from public.yacht_record_photos where id = photo.id;
  return jsonb_build_object('ok', true);
end;
$function$;

alter table private.bluedeck_storage_deletion_queue
  drop constraint bluedeck_storage_deletion_queue_bucket_check,
  drop constraint bluedeck_storage_deletion_queue_reason_check,
  add constraint bluedeck_storage_deletion_queue_bucket_check check (
    bucket_id in (
      'crew-documents', 'crew-portfolio', 'documents', 'task-photos',
      'yacht-documents', 'yacht-photos', 'yacht-records'
    )
  ),
  add constraint bluedeck_storage_deletion_queue_reason_check check (
    reason in (
      'canonical_path_repair', 'checklist_retention', 'legacy_task_orphan',
      'checklist_deleted', 'document_deleted', 'yacht_deleted',
      'account_deleted', 'unused_file', 'photo_deleted'
    )
  );

-- A photo that no record shows any more goes from the storage as well.
create function private.bluedeck_queue_record_photo()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason, source_id
  )
  select stored.id, stored.bucket_id, stored.name, 'photo_deleted', old.id
  from storage.objects as stored
  where stored.bucket_id = 'yacht-records'
    and stored.name = old.path
  on conflict (storage_object_id) do nothing;
  return null;
end;
$function$;
create trigger yacht_record_photos_queue_file
after delete on public.yacht_record_photos
for each row execute function private.bluedeck_queue_record_photo();

create or replace function private.bluedeck_storage_quota_context(p_bucket_id text, p_object_name text)
returns TABLE(resolved_quota_scope text, resolved_tenant_key text, primary_tenant_prefix text, secondary_tenant_prefix text)
language plpgsql
stable
set search_path to 'pg_catalog'
as $function$
declare
  path_tenant_id uuid;
  matching_profile_id uuid;
  matching_profile_user_id uuid;
  linked_profile_id uuid;
  tenant_is_account boolean;
begin
  case p_bucket_id
    when 'crew-portfolio' then
      resolved_quota_scope := 'crew-portfolio';
    when 'crew-documents' then
      resolved_quota_scope := 'crew-documents';
    when 'task-photos' then
      resolved_quota_scope := 'task-photos';
    when 'documents' then
      resolved_quota_scope := 'yacht-documents-combined';
    when 'yacht-documents' then
      resolved_quota_scope := 'yacht-documents-combined';
    when 'yacht-records' then
      resolved_quota_scope := 'yacht-records';
    else
      return;
  end case;

  path_tenant_id := private.bluedeck_storage_tenant_id(p_object_name);
  if path_tenant_id is null then
    raise exception using
      errcode = '23514',
      message = 'Quota-controlled storage paths require a canonical UUID tenant folder.';
  end if;

  if resolved_quota_scope in ('crew-portfolio', 'crew-documents') then
    select profile.id, profile.user_id
    into matching_profile_id, matching_profile_user_id
    from public.crew_profiles as profile
    where profile.id = path_tenant_id;
  end if;

  if resolved_quota_scope = 'crew-portfolio' then
    tenant_is_account := exists (
      select 1
      from auth.users as account
      where account.id = path_tenant_id
    );

    -- A UUID that identifies somebody else's linked profile and an auth user
    -- at once would make the Storage policy namespace ambiguous. Refuse new
    -- writes instead of charging either account incorrectly.
    if matching_profile_id is not null
      and matching_profile_user_id is not null
      and tenant_is_account
      and matching_profile_user_id <> path_tenant_id
    then
      raise exception using
        errcode = '23514',
        message = 'The crew portfolio tenant folder is ambiguous.';
    end if;

    if matching_profile_id is not null
      and matching_profile_user_id is not null
    then
      resolved_tenant_key := matching_profile_user_id::text;
      primary_tenant_prefix := matching_profile_id::text;
      if matching_profile_id <> matching_profile_user_id then
        secondary_tenant_prefix := matching_profile_user_id::text;
      end if;
    elsif tenant_is_account then
      resolved_tenant_key := path_tenant_id::text;
      primary_tenant_prefix := path_tenant_id::text;

      select profile.id
      into linked_profile_id
      from public.crew_profiles as profile
      where profile.user_id = path_tenant_id;

      if linked_profile_id is not null and linked_profile_id <> path_tenant_id then
        secondary_tenant_prefix := linked_profile_id::text;
      end if;
    elsif matching_profile_id is not null then
      -- Unlinked profiles remain isolated by profile ID. This preserves access
      -- for service workflows without inventing an unrelated account tenant.
      resolved_tenant_key := matching_profile_id::text;
      primary_tenant_prefix := matching_profile_id::text;
    else
      raise exception using
        errcode = '23503',
        message = 'Storage crew account or profile tenant does not exist.';
    end if;
  elsif resolved_quota_scope = 'crew-documents' then
    if matching_profile_id is null then
      raise exception using
        errcode = '23503',
        message = 'Storage crew profile tenant does not exist.';
    end if;

    resolved_tenant_key := coalesce(
      matching_profile_user_id,
      matching_profile_id
    )::text;
    primary_tenant_prefix := matching_profile_id::text;
  else
    if not exists (
      select 1
      from public.yachts as yacht
      where yacht.id = path_tenant_id
    ) then
      raise exception using
        errcode = '23503',
        message = 'Storage yacht tenant does not exist.';
    end if;

    resolved_tenant_key := path_tenant_id::text;
    primary_tenant_prefix := path_tenant_id::text;
  end if;

  return next;
end;
$function$;
create or replace function private.bluedeck_guard_storage_resource_quota()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog'
as $function$
declare
  excluded_id uuid;
  tenant_key text;
  primary_tenant_prefix text;
  secondary_tenant_prefix text;
  quota_scope text;
  old_tenant_key text;
  old_quota_scope text;
  old_lock_identity text;
  new_lock_identity text;
  maximum_objects bigint;
  maximum_bytes numeric;
  new_size bigint;
  object_count bigint;
  valid_size_count bigint;
  current_bytes numeric;
begin
  case new.bucket_id
    when 'crew-portfolio' then
      quota_scope := 'crew-portfolio';
      maximum_objects := 50;
      maximum_bytes := 100::numeric * 1024 * 1024;
    when 'crew-documents' then
      quota_scope := 'crew-documents';
      maximum_objects := 50;
      maximum_bytes := 250::numeric * 1024 * 1024;
    when 'task-photos' then
      quota_scope := 'task-photos';
      maximum_objects := 2500;
      maximum_bytes := 1::numeric * 1024 * 1024 * 1024;
    when 'documents' then
      quota_scope := 'yacht-documents-combined';
      maximum_objects := 250;
      maximum_bytes := 2::numeric * 1024 * 1024 * 1024;
    when 'yacht-documents' then
      quota_scope := 'yacht-documents-combined';
      maximum_objects := 250;
      maximum_bytes := 2::numeric * 1024 * 1024 * 1024;
    when 'yacht-records' then
      quota_scope := 'yacht-records';
      maximum_objects := 4000;
      maximum_bytes := 1.5::numeric * 1024 * 1024 * 1024;
    else
      quota_scope := null;
  end case;

  -- Lock the source of a move as well as its destination. Sorting the two lock
  -- identities prevents opposite concurrent moves from deadlocking, and makes
  -- newly available source capacity visible before another upload is checked.
  if tg_op = 'UPDATE'
    and old.bucket_id in (
      'crew-portfolio',
      'crew-documents',
      'task-photos',
      'documents',
      'yacht-documents',
      'yacht-records'
    )
  then
    begin
      select
        context.resolved_quota_scope,
        context.resolved_tenant_key
      into old_quota_scope, old_tenant_key
      from private.bluedeck_storage_quota_context(
        old.bucket_id,
        old.name
      ) as context;
    exception
      when check_violation or foreign_key_violation then
        -- Do not prevent a repair that moves an already orphaned or malformed
        -- legacy object out of a quota-controlled namespace.
        old_quota_scope := null;
        old_tenant_key := null;
    end;
  end if;

  if quota_scope is null then
    if old_quota_scope is not null then
      perform private.bluedeck_lock_resource_quota(
        'storage:' || old_quota_scope,
        old_tenant_key
      );
    end if;
    return new;
  end if;

  select
    context.resolved_tenant_key,
    context.primary_tenant_prefix,
    context.secondary_tenant_prefix
  into tenant_key, primary_tenant_prefix, secondary_tenant_prefix
  from private.bluedeck_storage_quota_context(
    new.bucket_id,
    new.name
  ) as context;

  new_size := private.bluedeck_storage_object_size_bytes(new.metadata);
  if new_size is null then
    raise exception using
      errcode = '23514',
      message = 'Storage object metadata requires a non-negative integer size.';
  end if;

  old_lock_identity := 'storage:' || old_quota_scope || ':' || old_tenant_key;
  new_lock_identity := 'storage:' || quota_scope || ':' || tenant_key;

  if old_quota_scope is null or old_lock_identity = new_lock_identity then
    perform private.bluedeck_lock_resource_quota(
      'storage:' || quota_scope,
      tenant_key
    );
  elsif old_lock_identity < new_lock_identity then
    perform private.bluedeck_lock_resource_quota(
      'storage:' || old_quota_scope,
      old_tenant_key
    );
    perform private.bluedeck_lock_resource_quota(
      'storage:' || quota_scope,
      tenant_key
    );
  else
    perform private.bluedeck_lock_resource_quota(
      'storage:' || quota_scope,
      tenant_key
    );
    perform private.bluedeck_lock_resource_quota(
      'storage:' || old_quota_scope,
      old_tenant_key
    );
  end if;

  if tg_op = 'UPDATE' then
    excluded_id := old.id;
  else
    -- Storage upserts run BEFORE INSERT triggers before resolving their
    -- bucket/name conflict. Resolve the existing object only after acquiring
    -- the tenant mutex, so two concurrent upserts of a newly-created path do
    -- not double-count one another at the object or byte ceiling.
    select object.id
    into excluded_id
    from storage.objects as object
    where object.bucket_id = new.bucket_id
      and object.name = new.name;
  end if;

  select
    pg_catalog.count(*),
    pg_catalog.count(candidate.size_bytes),
    coalesce(pg_catalog.sum(candidate.size_bytes::numeric), 0::numeric)
  into object_count, valid_size_count, current_bytes
  from (
    select private.bluedeck_storage_object_size_bytes(object.metadata) as size_bytes
    from storage.objects as object
    where (
        (quota_scope = 'crew-portfolio' and object.bucket_id = 'crew-portfolio')
        or (quota_scope = 'crew-documents' and object.bucket_id = 'crew-documents')
        or (quota_scope = 'task-photos' and object.bucket_id = 'task-photos')
        or (
          quota_scope = 'yacht-records' and object.bucket_id = 'yacht-records'
        )
        or (
          quota_scope = 'yacht-documents-combined'
          and object.bucket_id in ('documents', 'yacht-documents')
        )
      )
      -- Existing Storage indexes begin with bucket_id/name. Canonical UUID paths
      -- form half-open [tenant/, tenant0) ranges. crew-portfolio may have two
      -- such ranges because profile-ID and auth-user-ID paths share one quota.
      and (
        (
          object.name >= primary_tenant_prefix || '/'
          and object.name < primary_tenant_prefix || '0'
        )
        or (
          secondary_tenant_prefix is not null
          and object.name >= secondary_tenant_prefix || '/'
          and object.name < secondary_tenant_prefix || '0'
        )
      )
      and (excluded_id is null or object.id <> excluded_id)
  ) as candidate;

  if valid_size_count <> object_count then
    raise exception using
      errcode = '23514',
      message = 'Existing storage metadata is invalid for quota accounting.',
      hint = 'Repair the affected object metadata through the Storage API before writing more objects.';
  end if;

  if object_count >= maximum_objects then
    raise exception using
      errcode = '54000',
      message = pg_catalog.format(
        'The %s storage object limit has been reached.',
        quota_scope
      ),
      hint = 'Delete an existing object before uploading another one.';
  end if;

  if current_bytes + new_size::numeric > maximum_bytes then
    raise exception using
      errcode = '54000',
      message = pg_catalog.format(
        'The %s storage byte limit has been reached.',
        quota_scope
      ),
      hint = 'Delete existing files or upload a smaller replacement.';
  end if;

  return new;
end;
$function$;
create or replace function private.bluedeck_stored_file_is_used(p_bucket_id text, p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  folder uuid := private.bluedeck_storage_path_yacht_id(p_name);
begin
  if p_bucket_id = 'crew-portfolio' then
    return private.bluedeck_portfolio_file_is_used(p_name);
  end if;

  if p_bucket_id = 'yacht-photos' then
    return exists (
      select 1
      from public.yachts as yacht
      where yacht.owner_id = folder
        and yacht.photo_path = p_name
    );
  end if;

  if p_bucket_id = 'yacht-records' then
    return exists (
      select 1
      from public.yacht_record_photos as photo
      where photo.path = p_name
    );
  end if;

  if p_bucket_id = 'task-photos' then
    return exists (
      select 1
      from private.bluedeck_task_photo_bindings as binding
      where binding.object_name = p_name
    ) or exists (
      select 1
      from public.yacht_checklist_items as item
      where item.id = private.bluedeck_storage_path_task_id(p_name)
        and strpos(coalesce(item.note, ''), p_name) > 0
    );
  end if;

  return exists (
    select 1
    from public.crew_profiles as profile
    inner join public.crew_documents as document
      on document.crew_profile_id = profile.id
    where (profile.id = folder or profile.user_id = folder)
      and strpos(coalesce(document.file_url, ''), p_name) > 0
  ) or exists (
    select 1
    from public.yacht_documents as document
    where document.yacht_id = folder
      and strpos(coalesce(document.file_url, ''), p_name) > 0
  );
end;
$function$;
create or replace function private.bluedeck_queue_unused_files(p_limit integer)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  queued_files integer;
begin
  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason
  )
  select object.id, object.bucket_id, object.name, 'unused_file'
  from storage.objects as object
  where object.created_at < statement_timestamp() - interval '2 days'
    and (
      object.bucket_id in ('crew-portfolio', 'yacht-photos', 'yacht-records')
      or (
        object.bucket_id in ('crew-documents', 'documents', 'yacht-documents')
        and object.created_at > statement_timestamp() - interval '30 days'
      )
    )
    and char_length(object.name) <= 1024
    and position('..' in object.name) = 0
    and object.name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
    and not exists (
      select 1
      from private.bluedeck_files_kept_for_review as kept
      where kept.storage_object_id = object.id
    )
    and not private.bluedeck_stored_file_is_used(object.bucket_id, object.name)
  order by object.created_at, object.id
  limit least(greatest(coalesce(p_limit, 500), 1), 1000)
  on conflict (storage_object_id) do nothing;
  get diagnostics queued_files = row_count;
  return queued_files;
end;
$function$;
create or replace function private.bluedeck_remove_yacht(p_yacht_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private', 'storage'
as $function$
declare
  target record;
  queued_files integer;
begin
  select yacht.id, yacht.owner_id
  into target
  from public.yachts as yacht
  where yacht.id = p_yacht_id;

  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason, source_id
  )
  select object.id, object.bucket_id, object.name, 'yacht_deleted', target.id
  from storage.objects as object
  where (
      (
        object.bucket_id in (
          'documents', 'task-photos', 'yacht-documents', 'yacht-records'
        )
        and object.name like target.id::text || '/%'
      )
      or (
        object.bucket_id = 'yacht-photos'
        and object.name like
          target.owner_id::text || '/' || target.id::text || '/%'
      )
    )
    and char_length(object.name) <= 1024
    and position('..' in object.name) = 0
    and object.name ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
  on conflict (storage_object_id) do nothing;
  get diagnostics queued_files = row_count;

  -- Keep the used task identifiers while their yacht is still visible, as the
  -- retention job does.
  insert into private.bluedeck_checklist_item_tombstones (
    item_id, yacht_id, deleted_by, source
  )
  select item.id, target.id, null, 'item-delete'
  from public.yacht_checklist_items as item
  inner join public.yacht_checklists as checklist
    on checklist.id = item.checklist_id
  where checklist.yacht_id = target.id
  on conflict (item_id) do nothing;

  delete from public.crew_profiles as profile
  using private.crew_invitation_placeholders as placeholder
  where placeholder.yacht_id = target.id
    and profile.id = placeholder.crew_profile_id
    and profile.user_id is null;

  delete from public.yachts where id = target.id;
  delete from private.bluedeck_resource_quota_locks
  where resource_key = target.id::text;
  return queued_files;
end;
$function$;
-- 4. Who is told what --------------------------------------------------------

alter table private.bluedeck_notifications
  drop constraint bluedeck_notifications_kind_check,
  add constraint bluedeck_notifications_kind_check check (
    kind in (
      'crew_invited', 'invitation_answered', 'crew_left', 'crew_removed',
      'checklist_assigned', 'checklist_returned', 'checklist_done',
      'checklists_due', 'work_reported', 'work_urgent', 'work_assigned',
      'work_noted', 'work_done', 'work_due', 'document_expiring',
      'report_received', 'support_message'
    )
  );

create or replace function private.bluedeck_notify(p_user_id uuid, p_kind text, p_subject text, p_link text, p_facts jsonb, p_about_user_id uuid default null, p_yacht_id uuid default null)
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
    user_id, kind, subject, about_user_id, yacht_id, facts, link
  )
  values (
    p_user_id, p_kind, p_subject, p_about_user_id, p_yacht_id,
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
      'crew_left', 'checklist_assigned', 'checklist_returned',
      'checklist_done', 'checklists_due', 'work_reported', 'work_assigned',
      'work_noted', 'work_done', 'work_due'
    ) then interval '10 minutes' end
  );
exception
  when others then
    raise warning 'A notification (%) was not made: % %',
      p_kind, sqlstate, sqlerrm;
end;
$function$;
-- The captain hears of what the crew writes down and finishes, and whoever is
-- to do something hears of that.
create function private.bluedeck_note_work_order()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  subject text := case when tg_op = 'DELETE' then old.id else new.id end;
  yacht_name text;
  captain_id uuid;
  person_id uuid;
  link text;
  facts jsonb;
begin
  if tg_op = 'DELETE' then
    perform private.bluedeck_forget_notifications(
      array[
        'work_reported', 'work_urgent', 'work_assigned', 'work_noted',
        'work_done', 'work_due'
      ],
      subject
    );
    return null;
  end if;

  select yacht.name, yacht.owner_id
  into yacht_name, captain_id
  from public.yachts as yacht
  where yacht.id = new.yacht_id;
  link := format('/yachts/%s/work/%s', new.yacht_id, new.id);
  facts := jsonb_build_object(
    'title', new.title,
    'number', new.number,
    'yacht', yacht_name,
    'day', new.due_date,
    'name', private.bluedeck_person_name(new.changed_by)
  );

  if new.status = 'done' then
    if tg_op = 'UPDATE' and old.status <> 'done' then
      perform private.bluedeck_forget_notifications(
        array['work_reported', 'work_urgent', 'work_assigned', 'work_due'],
        subject
      );
      for person_id in
        select captain_id
        union
        select new.created_by
        where private.bluedeck_place_on_yacht(new.created_by, new.yacht_id)
          is not null
      loop
        perform private.bluedeck_notify(
          person_id, 'work_done', subject, link, facts, new.changed_by,
          new.yacht_id
        );
      end loop;
    end if;
    return null;
  end if;

  if tg_op = 'INSERT' then
    perform private.bluedeck_notify(
      captain_id,
      case when new.priority = 'urgent' then 'work_urgent'
        else 'work_reported' end,
      subject, link, facts, new.created_by, new.yacht_id
    );
  elsif old.status = 'done' then
    perform private.bluedeck_forget_notifications(array['work_done'], subject);
  elsif new.priority = 'urgent' and old.priority <> 'urgent' then
    perform private.bluedeck_forget_notifications(
      array['work_reported'], subject
    );
    perform private.bluedeck_notify(
      captain_id, 'work_urgent', subject, link, facts, new.changed_by,
      new.yacht_id
    );
  end if;

  if tg_op = 'INSERT'
    or old.status = 'done'
    or new.assigned_to is distinct from old.assigned_to
  then
    perform private.bluedeck_forget_notifications(
      array['work_assigned', 'work_due'], subject
    );
    select profile.user_id
    into person_id
    from public.crew_profiles as profile
    where profile.id = new.assigned_to;
    if found then
      perform private.bluedeck_notify(
        person_id, 'work_assigned', subject, link, facts, new.changed_by,
        new.yacht_id
      );
    end if;
  end if;
  return null;
end;
$function$;
create trigger yacht_work_orders_note
after insert or delete on public.yacht_work_orders
for each row execute function private.bluedeck_note_work_order();
create trigger yacht_work_orders_note_change
after update of status, priority, assigned_to on public.yacht_work_orders
for each row
when (
  old.status is distinct from new.status
  or old.priority is distinct from new.priority
  or old.assigned_to is distinct from new.assigned_to
)
execute function private.bluedeck_note_work_order();

-- Whoever takes part in it reads what is new: the captain, whoever wrote it
-- down, whoever does it, and whoever wrote something about it before.
create function private.bluedeck_note_work_note()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  work record;
  person_id uuid;
begin
  select entry.*, yacht.name as yacht_name, yacht.owner_id
  into work
  from public.yacht_work_orders as entry
  inner join public.yachts as yacht on yacht.id = entry.yacht_id
  where entry.id = new.work_order_id;
  for person_id in
    select person.id
    from (
      select work.owner_id as id
      union
      select work.created_by
      union
      select profile.user_id
      from public.crew_profiles as profile
      where profile.id = work.assigned_to
      union
      select note.created_by
      from public.yacht_work_notes as note
      where note.work_order_id = work.id
        and note.kind = 'note'
    ) as person
    where private.bluedeck_place_on_yacht(person.id, work.yacht_id) is not null
  loop
    perform private.bluedeck_notify(
      person_id,
      'work_noted',
      work.id::text,
      format('/yachts/%s/work/%s', work.yacht_id, work.id),
      jsonb_build_object(
        'title', work.title,
        'number', work.number,
        'yacht', work.yacht_name,
        'name', private.bluedeck_person_name(new.created_by),
        'text', new.body
      ),
      new.created_by,
      work.yacht_id
    );
  end loop;
  return null;
end;
$function$;
create trigger yacht_work_notes_note
after insert on public.yacht_work_notes
for each row when (new.kind = 'note')
execute function private.bluedeck_note_work_note();

create or replace function private.bluedeck_note_what_is_due(p_today date default current_date)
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
        document.document_type as name,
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

  -- Work with a day on it, on the morning of that day.
  for item in
    select
      work.id,
      work.yacht_id,
      work.title,
      work.number,
      work.due_date,
      yacht.name as yacht_name,
      coalesce(profile.user_id, yacht.owner_id) as user_id
    from public.yacht_work_orders as work
    inner join public.yachts as yacht on yacht.id = work.yacht_id
    left join public.crew_profiles as profile on profile.id = work.assigned_to
    where work.status <> 'done'
      and work.due_date between p_today - 2 and p_today
      and not exists (
        select 1
        from private.bluedeck_notifications as entry
        where entry.kind = 'work_due'
          and entry.subject = work.id::text
          and entry.facts ->> 'day' = work.due_date::text
      )
  loop
    perform private.bluedeck_notify(
      item.user_id,
      'work_due',
      item.id::text,
      format('/yachts/%s/work/%s', item.yacht_id, item.id),
      jsonb_build_object(
        'title', item.title,
        'number', item.number,
        'yacht', item.yacht_name,
        'day', item.due_date
      ),
      null,
      item.yacht_id
    );
    noted := noted + 1;
  end loop;

  return noted;
end;
$function$;
-- 5. Leaving, and the copy of the own data ----------------------------------

-- Whoever leaves a yacht leaves the open work to the others.

create or replace function private.bluedeck_forget_former_crew()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
begin
  if lower(btrim(coalesce(old.status, ''))) = 'active' then
    update public.yacht_imo_crew_lists as list
    set draft = jsonb_set(
          list.draft,
          '{crew}',
          private.bluedeck_imo_rows_on_board(list.yacht_id, list.draft -> 'crew')
        ),
        revision = list.revision + 1,
        updated_at = statement_timestamp()
    where list.yacht_id = old.yacht_id
      and list.draft -> 'crew' <>
        private.bluedeck_imo_rows_on_board(list.yacht_id, list.draft -> 'crew');
    update public.yacht_work_orders as work
    set assigned_to = null
    where work.yacht_id = old.yacht_id
      and work.assigned_to = old.crew_profile_id
      and work.status <> 'done'
      and not private.bluedeck_is_on_board(old.yacht_id, old.crew_profile_id);
  end if;
  return null;
end;
$function$;
create or replace function private.bluedeck_export_account_records(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  with account as (
    select member.*
    from auth.users as member
    where member.id = p_user_id
  ), mine as (
    select profile.*
    from public.crew_profiles as profile
    where profile.user_id = p_user_id
  )
  select jsonb_build_object(
    'account', jsonb_build_object(
      'name', coalesce(
        nullif(btrim(contact.full_name), ''),
        mine.full_name
      ),
      'email', account.email,
      'type', contact.role,
      'createdAt', account.created_at,
      'lastSignInAt', account.last_sign_in_at
    ),
    'acceptedPolicies', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'privacyPolicy', acceptance.privacy_policy_version,
        'termsOfUse', acceptance.terms_of_use_version,
        'acceptedAt', acceptance.accepted_at
      ) order by acceptance.accepted_at), '[]'::jsonb)
      from private.bluedeck_legal_acceptances as acceptance
      where acceptance.user_id = account.id
    ),
    'profile', case when mine.id is null then null else jsonb_build_object(
      'crewId', mine.public_crew_id,
      'name', mine.full_name,
      'email', mine.email,
      'phone', mine.phone,
      'location', mine.location,
      'nationality', mine.nationality,
      'dateOfBirth', mine.date_of_birth,
      'gender', mine.gender,
      'maritalStatus', mine.marital_status,
      'heightCm', mine.height_cm,
      'weightKg', mine.weight_kg,
      'smoker', mine.smoker,
      'visibleTattoos', mine.visible_tattoos,
      'positions', coalesce(
        to_jsonb(nullif(mine.current_positions, '{}'::text[])),
        to_jsonb(array_remove(array[mine.current_position], null))
      ),
      'languages', mine.languages,
      'skills', mine.personal_skills,
      'characteristics', mine.personal_characteristics,
      'summary', mine.bio,
      'photo', coalesce(
        private.bluedeck_stored_file(
          array['crew-portfolio'], mine.id::text, mine.profile_photo_url
        ),
        private.bluedeck_stored_file(
          array['crew-portfolio'], p_user_id::text, mine.profile_photo_url
        )
      )
    ) end,
    'experiences', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', entry.yacht_name,
        'position', entry.position,
        'from', entry.start_date,
        'to', entry.end_date,
        'yachtType', entry.yacht_type,
        'yachtSize', entry.yacht_size,
        'program', entry.yacht_program,
        'location', entry.location,
        'description', entry.description,
        'referencesOnRequest', entry.references_on_request,
        'photo', coalesce(
          private.bluedeck_stored_file(
            array['crew-portfolio'], mine.id::text, entry.photo_url
          ),
          private.bluedeck_stored_file(
            array['crew-portfolio'], p_user_id::text, entry.photo_url
          )
        )
      ) order by entry.start_date desc nulls last, entry.created_at),
      '[]'::jsonb)
      from public.crew_experiences as entry
      where entry.crew_profile_id = mine.id
    ),
    'references', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', entry.name,
        'role', entry.role,
        'yacht', entry.vessel,
        'phone', entry.phone,
        'email', entry.email,
        'shownOnCv', entry.show_on_cv
      ) order by entry.created_at), '[]'::jsonb)
      from public.crew_references as entry
      where entry.crew_profile_id = mine.id
    ),
    'documents', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', entry.document_type,
        'category', entry.category,
        'issuer', entry.issuer,
        'issuedOn', entry.issue_date,
        'expiresOn', entry.expiry_date,
        'noExpiry', entry.no_expiry,
        'shownOnCv', entry.show_on_cv,
        'file', private.bluedeck_stored_file(
          array['crew-documents', 'documents'],
          mine.id::text,
          entry.file_url
        )
      ) order by entry.created_at), '[]'::jsonb)
      from public.crew_documents as entry
      where entry.crew_profile_id = mine.id
    ),
    'photos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'location', entry.location,
        'shownOnCv', entry.show_on_profile,
        'addedAt', entry.created_at,
        'file', coalesce(
          private.bluedeck_stored_file(
            array['crew-portfolio'], mine.id::text, entry.image_url
          ),
          private.bluedeck_stored_file(
            array['crew-portfolio'], p_user_id::text, entry.image_url
          )
        )
      ) order by entry.created_at), '[]'::jsonb)
      from public.crew_portfolio_photos as entry
      where entry.crew_profile_id = mine.id
    ),
    'placesOnBoard', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', yacht.name,
        'position', membership.position,
        'department', membership.department,
        'status', membership.status,
        'from', membership.start_date,
        'to', membership.end_date
      ) order by membership.created_at), '[]'::jsonb)
      from public.yacht_crew_memberships as membership
      inner join public.yachts as yacht on yacht.id = membership.yacht_id
      where membership.crew_profile_id = mine.id
    ),
    'invitations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', yacht.name,
        'position', invitation.position,
        'status', invitation.status,
        'sentAt', invitation.created_at
      ) order by invitation.created_at), '[]'::jsonb)
      from public.crew_invitations as invitation
      inner join public.yachts as yacht on yacht.id = invitation.yacht_id
      where invitation.crew_profile_id = mine.id
        or exists (
          select 1
          from private.crew_invitation_targets as target
          where target.invitation_id = invitation.id
            and target.target_user_id = p_user_id
        )
    ),
    'finishedTasks', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', yacht.name,
        'checklist', checklist.title,
        'task', item.task_text,
        'finishedAt', item.completed_at
      ) order by item.completed_at desc nulls last), '[]'::jsonb)
      from public.yacht_checklist_items as item
      inner join public.yacht_checklists as checklist
        on checklist.id = item.checklist_id
      inner join public.yachts as yacht on yacht.id = checklist.yacht_id
      where item.completed_by = p_user_id::text
    ),
    'work', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', work.title,
        'yacht', yacht.name,
        'place', nullif(work.place, ''),
        'description', nullif(work.details, ''),
        'status', work.status,
        'addedAt', work.created_at
      ) order by work.created_at desc), '[]'::jsonb)
      from public.yacht_work_orders as work
      inner join public.yachts as yacht on yacht.id = work.yacht_id
      where work.created_by = p_user_id
    ),
    'workNotes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', work.title,
        'yacht', yacht.name,
        'message', note.body,
        'sentAt', note.created_at
      ) order by note.created_at desc), '[]'::jsonb)
      from public.yacht_work_notes as note
      inner join public.yacht_work_orders as work
        on work.id = note.work_order_id
      inner join public.yachts as yacht on yacht.id = work.yacht_id
      where note.created_by = p_user_id
        and note.body <> ''
    ),
    'workPhotos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', work.title,
        'yacht', yacht.name,
        'addedAt', photo.created_at,
        'file', jsonb_build_object(
          'bucket', 'yacht-records', 'path', photo.path
        )
      ) order by photo.created_at desc), '[]'::jsonb)
      from public.yacht_record_photos as photo
      inner join public.yacht_work_orders as work
        on work.id = photo.work_order_id
      inner join public.yachts as yacht on yacht.id = photo.yacht_id
      where photo.added_by = p_user_id
    ),
    'yachts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', yacht.name,
        'type', yacht.yacht_type,
        'model', yacht.model,
        'flag', yacht.flag,
        'crewSize', yacht.crew_size,
        'addedAt', yacht.created_at,
        'photo', private.bluedeck_stored_file(
          array['yacht-photos'], p_user_id::text, yacht.photo_path
        ),
        'crew', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'name', profile.full_name,
            'position', membership.position,
            'department', membership.department,
            'status', membership.status,
            'from', membership.start_date,
            'to', membership.end_date
          ) order by membership.created_at), '[]'::jsonb)
          from public.yacht_crew_memberships as membership
          inner join public.crew_profiles as profile
            on profile.id = membership.crew_profile_id
          where membership.yacht_id = yacht.id
        ),
        'documents', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'name', document.title,
            'category', document.category,
            'expiresOn', document.expiry_date,
            'addedAt', document.created_at,
            'file', private.bluedeck_stored_file(
              array['documents', 'yacht-documents'],
              yacht.id::text,
              document.file_url
            )
          ) order by document.created_at), '[]'::jsonb)
          from public.yacht_documents as document
          where document.yacht_id = yacht.id
        ),
        'checklists', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'title', checklist.title,
            'department', checklist.department,
            'status', checklist.status,
            'dueOn', checklist.due_date,
            'finishedAt', checklist.completed_at,
            'tasks', (
              select count(*)
              from public.yacht_checklist_items as item
              where item.checklist_id = checklist.id
            )
          ) order by checklist.created_at), '[]'::jsonb)
          from public.yacht_checklists as checklist
          where checklist.yacht_id = yacht.id
        )
      ) order by yacht.created_at), '[]'::jsonb)
      from public.yachts as yacht
      where yacht.owner_id = p_user_id
    ),
    'messagesToBlueDeck', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'topic', message.topic,
        'message', message.message,
        'sentAt', message.created_at
      ) order by message.created_at), '[]'::jsonb)
      from public.contact_messages as message
      where message.email = lower(btrim(account.email))
    )
  )
  from account
  left join mine on true
  left join public.profiles as contact on contact.id = account.id;
$function$;
-- 6. Rights -------------------------------------------------------------------

revoke all on function
  private.bluedeck_place_on_yacht(uuid, uuid),
  private.bluedeck_is_on_board(uuid, uuid),
  private.bluedeck_queue_record_photo(),
  private.bluedeck_note_work_order(),
  private.bluedeck_note_work_note()
from public;

revoke all on function
  public.bluedeck_open_yacht(uuid, uuid),
  public.bluedeck_add_work_order(uuid, uuid, uuid, jsonb),
  public.bluedeck_change_work_order(uuid, uuid, jsonb),
  public.bluedeck_write_work_note(uuid, uuid, uuid, text),
  public.bluedeck_delete_work_order(uuid, uuid),
  public.bluedeck_add_record_photo(uuid, uuid, uuid, text),
  public.bluedeck_delete_record_photo(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.bluedeck_open_yacht(uuid, uuid),
  public.bluedeck_add_work_order(uuid, uuid, uuid, jsonb),
  public.bluedeck_change_work_order(uuid, uuid, jsonb),
  public.bluedeck_write_work_note(uuid, uuid, uuid, text),
  public.bluedeck_delete_work_order(uuid, uuid),
  public.bluedeck_add_record_photo(uuid, uuid, uuid, text),
  public.bluedeck_delete_record_photo(uuid, uuid)
to service_role;

commit;
