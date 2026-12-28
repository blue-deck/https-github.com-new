-- Transactional check of repeating checklists: what the captain wrote comes
-- again, and nothing of what the crew did with it. Isolated actors and rows are
-- rolled back at the end.

begin;

set local timezone = 'UTC';
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

do $seed$
declare
  owner_user_id uuid := gen_random_uuid();
  crew_user_id uuid := gen_random_uuid();
  crew_profile_id uuid := gen_random_uuid();
  yacht_id uuid := gen_random_uuid();
  first_item_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  )
  values
    (
      owner_user_id,
      'authenticated',
      'authenticated',
      'recurring-owner-' || owner_user_id || '@example.invalid',
      '',
      now(),
      '{}'::jsonb,
      '{"role":"owner","full_name":"Recurring Smoke Owner"}'::jsonb,
      now(),
      now()
    ),
    (
      crew_user_id,
      'authenticated',
      'authenticated',
      'recurring-crew-' || crew_user_id || '@example.invalid',
      '',
      now(),
      '{}'::jsonb,
      '{"role":"crew","full_name":"Recurring Smoke Crew"}'::jsonb,
      now(),
      now()
    );

  insert into public.crew_profiles (
    id,
    user_id,
    public_crew_id,
    full_name,
    email,
    current_position,
    status
  )
  values (
    crew_profile_id,
    crew_user_id,
    'SMOKE-REC-' || left(crew_profile_id::text, 8),
    'Recurring Smoke Crew',
    'recurring-crew-' || crew_user_id || '@example.invalid',
    'Deckhand',
    'active'
  );

  insert into public.yachts (id, name, model, flag, owner_id)
  values (
    yacht_id,
    'Recurring Checklist Smoke Yacht',
    'Test 50',
    'Malta',
    owner_user_id
  );

  insert into public.yacht_crew_memberships (
    yacht_id,
    crew_profile_id,
    position,
    department,
    status
  )
  values (
    yacht_id,
    crew_profile_id,
    'Deckhand',
    'Deck',
    'active'
  );

  perform set_config('bluedeck_smoke.owner_user_id', owner_user_id::text, true);
  perform set_config('bluedeck_smoke.crew_user_id', crew_user_id::text, true);
  perform set_config('bluedeck_smoke.crew_profile_id', crew_profile_id::text, true);
  perform set_config('bluedeck_smoke.yacht_id', yacht_id::text, true);
  perform set_config('bluedeck_smoke.first_item_id', first_item_id::text, true);
  perform set_config(
    'bluedeck_smoke.second_item_id', gen_random_uuid()::text, true
  );
  perform set_config(
    'bluedeck_smoke.captain_before_path',
    yacht_id::text || '/manual-checklist/' || gen_random_uuid()
      || '/before.jpg',
    true
  );
  perform set_config(
    'bluedeck_smoke.crew_after_path',
    yacht_id::text || '/' || first_item_id::text || '/after-crew-evidence.jpg',
    true
  );
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values
    (
      'task-photos',
      current_setting('bluedeck_smoke.captain_before_path'),
      owner_user_id::text,
      '{"size":1}'
    ),
    (
      'task-photos',
      current_setting('bluedeck_smoke.crew_after_path'),
      crew_user_id::text,
      '{"size":1}'
    );
end;
$seed$;

-- The captain sends a repeating checklist, and the crew works on it.
do $work$
declare
  crew_user_id uuid := current_setting('bluedeck_smoke.crew_user_id')::uuid;
  first_item_id uuid := current_setting('bluedeck_smoke.first_item_id')::uuid;
  root_id uuid;
  zero_task_rejected boolean := false;
begin
  root_id := public.bluedeck_create_checklist(
    current_setting('bluedeck_smoke.owner_user_id')::uuid,
    jsonb_build_object(
      'yacht_id', current_setting('bluedeck_smoke.yacht_id'),
      'title', 'Recurring Bilge Inspection',
      'department', 'Deck',
      'checklist_type', 'Safety',
      'assigned_to', current_setting('bluedeck_smoke.crew_profile_id'),
      'due_date', '2198-12-31',
      'recurrence_enabled', true,
      'recurrence_time_zone', 'Europe/Istanbul',
      'items', jsonb_build_object(
        'frequency', 'Daily',
        'captain_note', 'Follow the written procedure.',
        'source_template', 'manual',
        'summary', 'Recurring smoke fixture.',
        'tasks', jsonb_build_array('Inspect pump', 'Secure hatch'),
        'completed', true,
        'after_photo_url', 'must-not-propagate.jpg',
        'photos', jsonb_build_object('after', 'must-not-propagate-nested.jpg')
      )
    ),
    jsonb_build_array(
      jsonb_build_object(
        'id', first_item_id,
        'text', 'Inspect pump',
        'before_photo', current_setting('bluedeck_smoke.captain_before_path')
      ),
      jsonb_build_object(
        'id', current_setting('bluedeck_smoke.second_item_id'),
        'text', 'Secure hatch'
      )
    )
  );
  perform set_config('bluedeck_smoke.root_id', root_id::text, true);

  if not (
    public.bluedeck_tick_checklist_task(
      crew_user_id, root_id, first_item_id, true
    ) ->> 'ok'
  )::boolean
    or not (
      public.bluedeck_set_checklist_task_photo(
        crew_user_id,
        root_id,
        first_item_id,
        current_setting('bluedeck_smoke.crew_after_path')
      ) ->> 'ok'
    )::boolean
  then
    raise exception 'The crew could not work on a repeating checklist.';
  end if;

  -- A better wording reaches the next period.
  update public.yacht_checklist_items
  set task_text = 'Inspect bilge pump and alarm'
  where id = first_item_id;

  begin
    delete from public.yacht_checklist_items
    where checklist_id = root_id;
  exception
    when check_violation then
      zero_task_rejected := true;
  end;
  if not zero_task_rejected or (
    select count(*)
    from public.yacht_checklist_items
    where checklist_id = root_id
  ) <> 2 then
    raise exception 'An enabled recurring root was allowed to lose every task.';
  end if;
end;
$work$;

do $creation_assertions$
declare
  root_id uuid := current_setting('bluedeck_smoke.root_id')::uuid;
  expected_template jsonb := jsonb_build_array(
    jsonb_build_object(
      'source_item_id', current_setting('bluedeck_smoke.first_item_id'),
      'task_text', 'Inspect bilge pump and alarm',
      'before_photo_url', current_setting('bluedeck_smoke.captain_before_path')
    ),
    jsonb_build_object(
      'source_item_id', current_setting('bluedeck_smoke.second_item_id'),
      'task_text', 'Secure hatch'
    )
  );
  first_result jsonb;
  second_result jsonb;
  weekly_result jsonb;
  monthly_result jsonb;
  invalid_period_result jsonb;
  child_result jsonb;
  cloned_id uuid;
  cloned_row public.yacht_checklists%rowtype;
  cloned_task_count integer;
  cloned_created_at_count integer;
  cloned_task_order text[];
  period_mutation_rejected boolean := false;
begin
  if (
    select recurrence_template
    from public.yacht_checklists
    where id = root_id
  ) is distinct from expected_template then
    raise exception 'Crew evidence unexpectedly changed the future-period snapshot.';
  end if;

  if (
    select recurrence_key
    from public.yacht_checklists
    where id = root_id
  ) is distinct from encode(extensions.digest(lower(root_id::text), 'sha256'), 'hex') then
    raise exception 'The source recurrence key is not rooted in the canonical UUID.';
  end if;

  invalid_period_result := public.bluedeck_create_recurring_checklist(
    root_id,
    '2199-01-02',
    '2199-01-01'::date
  );
  if invalid_period_result ->> 'reason' is distinct from 'invalid_period' then
    raise exception 'A mismatched period key was accepted: %', invalid_period_result;
  end if;

  first_result := public.bluedeck_create_recurring_checklist(
    root_id,
    '2199-01-01',
    '2199-01-01'::date
  );
  if coalesce((first_result ->> 'created')::boolean, false) is distinct from true then
    raise exception 'First canonical renewal failed: %', first_result;
  end if;

  cloned_id := (first_result ->> 'checklist_id')::uuid;
  second_result := public.bluedeck_create_recurring_checklist(
    root_id,
    '2199-01-01',
    '2199-01-01'::date
  );
  if coalesce((second_result ->> 'created')::boolean, true) is distinct from false then
    raise exception 'Canonical renewal was not idempotent: %', second_result;
  end if;

  child_result := public.bluedeck_create_recurring_checklist(
    cloned_id,
    '2199-01-02',
    '2199-01-02'::date
  );
  if child_result ->> 'reason' is distinct from 'source_ineligible' then
    raise exception 'A generated checklist became a recurrence source: %', child_result;
  end if;

  select checklist.*
  into strict cloned_row
  from public.yacht_checklists as checklist
  where checklist.id = cloned_id;

  if cloned_row.recurrence_enabled is distinct from false
    or cloned_row.recurrence_template is not null
    or cloned_row.recurring_from is distinct from root_id
    or cloned_row.recurrence_key is distinct from
      encode(extensions.digest(lower(root_id::text), 'sha256'), 'hex')
    or cloned_row.recurrence_period is distinct from '2199-01-01'
    or cloned_row.status is distinct from 'open'
    or cloned_row.completed_at is not null
  then
    raise exception 'Generated checklist lineage or clean state is invalid.';
  end if;

  begin
    update public.yacht_checklists
    set due_date = '2199-01-02'::date
    where id = cloned_id;
  exception
    when check_violation then
      period_mutation_rejected := true;
  end;
  if not period_mutation_rejected then
    raise exception 'A generated daily period drifted away from its due date.';
  end if;

  if cloned_row.items -> 'tasks' is distinct from
      '["Inspect bilge pump and alarm","Secure hatch"]'::jsonb
    or cloned_row.items ?| array[
      'after_photo_url',
      'before_photo_url',
      'completed',
      'completed_at',
      'completed_by',
      'photos'
    ]
  then
    raise exception 'Generated checklist metadata contains stale tasks or evidence: %',
      cloned_row.items;
  end if;

  select
    count(*)::integer,
    count(distinct item.created_at)::integer,
    array_agg(item.task_text order by item.created_at, item.id)
  into cloned_task_count, cloned_created_at_count, cloned_task_order
  from public.yacht_checklist_items as item
  where item.checklist_id = cloned_id;

  if cloned_task_count <> 2
    or cloned_created_at_count <> 2
    or cloned_task_order is distinct from
      array['Inspect bilge pump and alarm', 'Secure hatch']::text[]
    or exists (
      select 1
      from public.yacht_checklist_items as item
      where item.checklist_id = cloned_id
        and (
          item.completed is distinct from false
          or item.completed_at is not null
          or item.completed_by is not null
        )
    )
    or not exists (
      select 1
      from public.yacht_checklist_items as item
      where item.checklist_id = cloned_id
        and item.task_text = 'Inspect bilge pump and alarm'
        and item.note::jsonb = jsonb_build_object(
          'before_photo_url',
          current_setting('bluedeck_smoke.captain_before_path')
        )
    )
    or exists (
      select 1
      from public.yacht_checklist_items as item
      where item.checklist_id = cloned_id
        and coalesce(item.note, '') ilike any (
          array['%after%', '%completed%']
        )
    )
  then
    raise exception 'Generated task rows did not clone only sanitized authored instructions.';
  end if;

  update public.yacht_checklists
  set items = jsonb_set(items, '{frequency}', to_jsonb('Weekly'::text), true)
  where id = root_id;

  weekly_result := public.bluedeck_create_recurring_checklist(
    root_id,
    to_char('2199-01-07'::date, 'IYYY-"W"IW'),
    '2199-01-07'::date
  );
  if coalesce((weekly_result ->> 'created')::boolean, false) is distinct from true
    or not exists (
      select 1
      from public.yacht_checklists as checklist
      where checklist.id = (weekly_result ->> 'checklist_id')::uuid
        and checklist.recurring_from = root_id
        and checklist.recurrence_period =
          to_char('2199-01-07'::date, 'IYYY-"W"IW')
        and checklist.due_date = '2199-01-07'::date
    )
  then
    raise exception 'A valid weekly recurrence period was not created: %',
      weekly_result;
  end if;

  update public.yacht_checklists
  set items = jsonb_set(items, '{frequency}', to_jsonb('Monthly'::text), true)
  where id = root_id;

  monthly_result := public.bluedeck_create_recurring_checklist(
    root_id,
    to_char('2199-02-14'::date, 'YYYY-MM'),
    '2199-02-14'::date
  );
  if coalesce((monthly_result ->> 'created')::boolean, false) is distinct from true
    or not exists (
      select 1
      from public.yacht_checklists as checklist
      where checklist.id = (monthly_result ->> 'checklist_id')::uuid
        and checklist.recurring_from = root_id
        and checklist.recurrence_period = to_char('2199-02-14'::date, 'YYYY-MM')
        and checklist.due_date = '2199-02-14'::date
    )
  then
    raise exception 'A valid monthly recurrence period was not created: %',
      monthly_result;
  end if;
end;
$creation_assertions$;

rollback;
