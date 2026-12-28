-- Everything about a checklist goes through the site. Until now a browser
-- ticked the tasks and stored new checklists itself.
--
-- 1. What somebody does with a checklist they were given: tick a task, show
--    how it looks now, hand the finished list back.
-- 2. What a captain sends.
-- 3. News about couples and teams leads to the page about them.
--
-- A page that is still open from before goes on working: what it uses stays
-- until a later migration takes it away.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

-- 1. The crew member --------------------------------------------------------

-- The checklist of a person who is on board, held until it is changed. Lists
-- stay with the yacht once somebody has left it. The place on board is held
-- first, as it is when a stay ends: otherwise the two could wait for each
-- other.
create function private.bluedeck_lock_own_checklist(
  p_actor_user_id uuid,
  p_checklist_id uuid
)
returns public.yacht_checklists
language plpgsql
security definer
set search_path to ''
as $function$
declare
  list public.yacht_checklists;
  person_id uuid;
begin
  select checklist.yacht_id, profile.id
  into list.yacht_id, person_id
  from public.yacht_checklists as checklist
  inner join public.crew_profiles as profile
    on profile.id = checklist.assigned_to
  where checklist.id = p_checklist_id
    and profile.user_id = p_actor_user_id;
  if not found
    or not private.bluedeck_lock_active_checklist_assignee(
      list.yacht_id, person_id
    )
  then
    return null;
  end if;

  select checklist.*
  into list
  from public.yacht_checklists as checklist
  where checklist.id = p_checklist_id
    and checklist.yacht_id = list.yacht_id
    and checklist.assigned_to = person_id
  for update;
  return list;
end;
$function$;

create function public.bluedeck_tick_checklist_task(
  p_actor_user_id uuid,
  p_checklist_id uuid,
  p_task_id uuid,
  p_completed boolean
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  list public.yacht_checklists := private.bluedeck_lock_own_checklist(
    p_actor_user_id, p_checklist_id
  );
  done_at timestamptz;
begin
  if p_completed is null then
    raise exception using
      errcode = '22023',
      message = 'A task is done or it is not.';
  end if;
  if list.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if list.status = 'completed' then
    return jsonb_build_object('ok', false, 'reason', 'not_open');
  end if;

  -- When the same tick arrives twice, the first one counts.
  update public.yacht_checklist_items as task
  set completed = p_completed,
      completed_at = case when p_completed then statement_timestamp() end,
      completed_by = case when p_completed then p_actor_user_id::text end
  where task.id = p_task_id
    and task.checklist_id = list.id
    and task.completed is distinct from p_completed;

  select task.completed_at
  into done_at
  from public.yacht_checklist_items as task
  where task.id = p_task_id
    and task.checklist_id = list.id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'completedAt', done_at);
end;
$function$;

create function public.bluedeck_set_checklist_task_photo(
  p_actor_user_id uuid,
  p_checklist_id uuid,
  p_task_id uuid,
  p_photo_path text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  list public.yacht_checklists := private.bluedeck_lock_own_checklist(
    p_actor_user_id, p_checklist_id
  );
  task public.yacht_checklist_items;
  facts jsonb;
  former_path text;
begin
  if list.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  -- Once the list is handed back there is one more day for photos.
  if not private.bluedeck_checklist_evidence_is_mutable(
    list.status, list.completed_at
  ) then
    return jsonb_build_object('ok', false, 'reason', 'too_late');
  end if;

  select item.*
  into task
  from public.yacht_checklist_items as item
  where item.id = p_task_id
    and item.checklist_id = list.id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- The photo lies in the folder of this task, and this person put it there.
  if private.bluedeck_storage_path_yacht_id(p_photo_path)
      is distinct from list.yacht_id
    or private.bluedeck_storage_path_task_id(p_photo_path)
      is distinct from task.id
    or not exists (
      select 1
      from storage.objects as stored
      where stored.bucket_id = 'task-photos'
        and stored.name = p_photo_path
        and coalesce(stored.owner_id, stored.owner::text)
          = p_actor_user_id::text
    )
  then
    return jsonb_build_object('ok', false, 'reason', 'file_missing');
  end if;

  facts := private.bluedeck_try_jsonb(task.note);
  if jsonb_typeof(facts) is distinct from 'object' then
    facts := '{}'::jsonb;
  end if;
  former_path := private.bluedeck_task_photo_reference_path(coalesce(
    nullif(btrim(facts ->> 'after_photo_url'), ''),
    facts #>> '{photos,after}'
  ));

  update public.yacht_checklist_items as item
  set note = (
    (facts #- '{photos,after}')
      || jsonb_build_object('after_photo_url', p_photo_path)
  )::text
  where item.id = task.id;

  -- Nothing shows the photo it replaces any more.
  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id, bucket_id, object_name, reason, source_id
  )
  select stored.id, stored.bucket_id, stored.name, 'unused_file', task.id
  from storage.objects as stored
  where stored.bucket_id = 'task-photos'
    and stored.name = former_path
    and stored.name <> p_photo_path
    and private.bluedeck_storage_path_task_id(stored.name) = task.id
    and stored.name is distinct from private.bluedeck_task_photo_reference_path(
      coalesce(
        nullif(btrim(facts ->> 'before_photo_url'), ''),
        facts #>> '{photos,before}'
      )
    )
  on conflict (storage_object_id) do nothing;
  return jsonb_build_object('ok', true);
end;
$function$;

create function public.bluedeck_finish_checklist(
  p_actor_user_id uuid,
  p_checklist_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  list public.yacht_checklists := private.bluedeck_lock_own_checklist(
    p_actor_user_id, p_checklist_id
  );
begin
  if list.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  -- The answer to an earlier attempt may have been lost on its way.
  if list.status = 'completed' then
    return jsonb_build_object('ok', true);
  end if;
  if not coalesce((
    select bool_and(task.completed is true)
    from public.yacht_checklist_items as task
    where task.checklist_id = list.id
  ), false) then
    return jsonb_build_object('ok', false, 'reason', 'tasks_left');
  end if;

  update public.yacht_checklists as checklist
  set status = 'completed',
      completed_at = statement_timestamp()
  where checklist.id = list.id;
  return jsonb_build_object('ok', true);
end;
$function$;

-- What a repeating checklist hands out next depends on the words and the
-- photos of the captain, not on a tick.
drop trigger bluedeck_refresh_recurrence_after_item
  on public.yacht_checklist_items;
create trigger bluedeck_refresh_recurrence_after_item
after insert or delete or update of checklist_id, task_text, note
on public.yacht_checklist_items
for each row execute function private.bluedeck_refresh_recurrence_after_item();

-- 2. The captain ------------------------------------------------------------

create function public.bluedeck_create_checklist(
  p_actor_user_id uuid,
  p_checklist jsonb,
  p_tasks jsonb
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  new_checklist_id uuid := gen_random_uuid();
  target_yacht_id uuid := (p_checklist ->> 'yacht_id')::uuid;
  assignee_id uuid := (p_checklist ->> 'assigned_to')::uuid;
  photo_path text;
begin
  if jsonb_typeof(p_checklist) is distinct from 'object'
    or jsonb_typeof(p_tasks) is distinct from 'array'
    or jsonb_array_length(p_tasks) not between 1 and 200
  then
    raise exception using
      errcode = '22023',
      message = 'A checklist needs between 1 and 200 tasks.';
  end if;

  if not exists (
    select 1
    from public.yachts as yacht
    where yacht.id = target_yacht_id
      and yacht.owner_id = p_actor_user_id
  ) then
    raise exception using
      errcode = '42501',
      message = 'Only the captain of a yacht sends its checklists.';
  end if;
  if not private.bluedeck_lock_active_checklist_assignee(
    target_yacht_id, assignee_id
  ) then
    raise exception using
      errcode = '42501',
      message = 'A checklist goes to somebody on board.';
  end if;

  -- The captain's photos wait in a folder of their own until a task shows
  -- them. A photo somebody else put there, or an older one, is not taken.
  for photo_path in
    select distinct btrim(task.value ->> 'before_photo')
    from jsonb_array_elements(p_tasks) as task(value)
    where btrim(coalesce(task.value ->> 'before_photo', '')) <> ''
    order by 1
  loop
    perform pg_advisory_xact_lock(
      hashtextextended('bluedeck:task-photo-binding:' || photo_path, 0)
    );
    if not private.bluedeck_is_staged_manager_task_photo(photo_path)
      or private.bluedeck_storage_path_yacht_id(photo_path)
        is distinct from target_yacht_id
      or exists (
        select 1
        from private.bluedeck_task_photo_bindings as binding
        where binding.object_name = photo_path
      )
      or not exists (
        select 1
        from storage.objects as stored
        where stored.bucket_id = 'task-photos'
          and stored.name = photo_path
          and coalesce(stored.owner_id, stored.owner::text)
            = p_actor_user_id::text
      )
    then
      raise exception using
        errcode = '42501',
        message = 'A task shows a new photo of its captain.';
    end if;
  end loop;

  insert into public.yacht_checklists (
    id,
    yacht_id,
    title,
    department,
    checklist_type,
    assigned_to,
    due_date,
    status,
    recurrence_enabled,
    recurrence_time_zone,
    items
  )
  values (
    new_checklist_id,
    target_yacht_id,
    btrim(p_checklist ->> 'title'),
    btrim(p_checklist ->> 'department'),
    btrim(p_checklist ->> 'checklist_type'),
    assignee_id,
    (p_checklist ->> 'due_date')::date,
    'open',
    coalesce((p_checklist ->> 'recurrence_enabled')::boolean, false),
    p_checklist ->> 'recurrence_time_zone',
    p_checklist -> 'items'
  );

  -- Tasks keep the order in which the captain wrote them.
  insert into public.yacht_checklist_items (
    id,
    checklist_id,
    task_text,
    completed,
    note,
    created_at
  )
  select
    coalesce((task.value ->> 'id')::uuid, gen_random_uuid()),
    new_checklist_id,
    btrim(task.value ->> 'text'),
    false,
    case
      when btrim(coalesce(task.value ->> 'before_photo', '')) <> ''
      then jsonb_build_object(
        'before_photo_url', btrim(task.value ->> 'before_photo')
      )::text
    end,
    statement_timestamp()
      + interval '1 microsecond' * (task.ordinality - 1)::double precision
  from jsonb_array_elements(p_tasks) with ordinality as task(value, ordinality)
  order by task.ordinality;

  return new_checklist_id;
end;
$function$;

-- 3. Couples and teams ------------------------------------------------------

create or replace function private.bluedeck_note_team()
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
      '/portal/team',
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
      '/portal/team',
      jsonb_build_object(
        'name', private.bluedeck_person_name(new.recipient_user_id)
      ),
      new.recipient_user_id
    );
  end if;
  return null;
end;
$function$;

update private.bluedeck_notifications as entry
set link = '/portal/team'
where entry.kind in ('team_invited', 'team_accepted')
  and entry.link = '/dashboard';

-- Who may call what ---------------------------------------------------------

revoke all on function
  private.bluedeck_lock_own_checklist(uuid, uuid),
  public.bluedeck_tick_checklist_task(uuid, uuid, uuid, boolean),
  public.bluedeck_set_checklist_task_photo(uuid, uuid, uuid, text),
  public.bluedeck_finish_checklist(uuid, uuid),
  public.bluedeck_create_checklist(uuid, jsonb, jsonb)
from public, anon, authenticated, service_role;

grant execute on function
  public.bluedeck_tick_checklist_task(uuid, uuid, uuid, boolean),
  public.bluedeck_set_checklist_task_photo(uuid, uuid, uuid, text),
  public.bluedeck_finish_checklist(uuid, uuid),
  public.bluedeck_create_checklist(uuid, jsonb, jsonb)
to service_role;

commit;
