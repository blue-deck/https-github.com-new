-- Recurring checklists follow the yacht's local day, do not repeat the first
-- period, and one full yacht never stops the others. Everything rolls back.

begin;

set local timezone = 'UTC';
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- Only the fixtures below take part in this run.
update public.yacht_checklists
set recurrence_enabled = false
where recurrence_enabled is true;

do $test$
declare
  owner_user_id uuid := gen_random_uuid();
  crew_user_id uuid := gen_random_uuid();
  crew_id uuid := gen_random_uuid();
  first_yacht_id uuid := gen_random_uuid();
  full_yacht_id uuid := gen_random_uuid();
  daily_id uuid := gen_random_uuid();
  weekly_id uuid := gen_random_uuid();
  unknown_zone_id uuid := gen_random_uuid();
  full_root_id uuid := gen_random_uuid();
  result jsonb;
  saved_zone text;
  child public.yacht_checklists%rowtype;
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (
      owner_user_id, 'authenticated', 'authenticated',
      'local-days-owner-' || owner_user_id || '@example.invalid', '', now(),
      '{}'::jsonb, '{"role":"owner","full_name":"Local Days Owner"}'::jsonb,
      now(), now()
    ),
    (
      crew_user_id, 'authenticated', 'authenticated',
      'local-days-crew-' || crew_user_id || '@example.invalid', '', now(),
      '{}'::jsonb, '{"role":"crew","full_name":"Local Days Crew"}'::jsonb,
      now(), now()
    );

  insert into public.profiles (id, email, full_name, role)
  values
    (
      owner_user_id,
      'local-days-owner-' || owner_user_id || '@example.invalid',
      'Local Days Owner', 'owner'
    ),
    (
      crew_user_id,
      'local-days-crew-' || crew_user_id || '@example.invalid',
      'Local Days Crew', 'crew'
    );

  insert into public.crew_profiles (
    id, user_id, public_crew_id, full_name, email, current_position, status
  )
  values (
    crew_id, crew_user_id, 'LOCAL-DAY',
    'Local Days Crew',
    'local-days-crew-' || crew_user_id || '@example.invalid',
    'Deckhand', 'active'
  );

  insert into public.yachts (id, name, owner_id)
  values
    (first_yacht_id, 'Local Days Yacht', owner_user_id),
    (full_yacht_id, 'Full Yacht', owner_user_id);

  insert into public.yacht_crew_memberships (
    yacht_id, crew_profile_id, position, department, status
  )
  values
    (first_yacht_id, crew_id, 'Deckhand', 'Deck', 'active'),
    (full_yacht_id, crew_id, 'Deckhand', 'Deck', 'active');

  insert into public.yacht_checklists (
    id, yacht_id, title, department, checklist_type, assigned_to, items,
    status, recurrence_enabled, recurrence_time_zone, created_at
  )
  values
    (
      daily_id, first_yacht_id, 'Daily deck', 'Deck', 'Deck Operations',
      crew_id,
      '{"frequency":"Daily","tasks":["Wash deck"]}'::jsonb,
      'open', true, 'Europe/Istanbul', '2197-03-01 22:30:00+00'
    ),
    (
      weekly_id, first_yacht_id, 'Weekly safety', 'Safety', 'Safety',
      crew_id,
      '{"frequency":"Weekly","tasks":["Check life rafts"]}'::jsonb,
      'open', true, null, '2197-03-01 10:00:00+00'
    ),
    (
      unknown_zone_id, first_yacht_id, 'Unknown zone', 'Deck', 'Deck',
      crew_id,
      '{"frequency":"One-time","tasks":["Test"]}'::jsonb,
      'open', false, 'Mars/Olympus_Mons', '2197-03-01 10:00:00+00'
    );

  select recurrence_time_zone into saved_zone
  from public.yacht_checklists where id = unknown_zone_id;
  if saved_zone is not null then
    raise exception 'An unknown time zone was kept: %', saved_zone;
  end if;

  -- 00:05 UTC is 03:05 on the same Istanbul day the list was made.
  result := private.bluedeck_renew_recurring_checklists(
    '2197-03-02 00:05:00+00'
  );
  if (result ->> 'created')::integer <> 0 then
    raise exception 'The first day was repeated: %', result;
  end if;

  result := private.bluedeck_renew_recurring_checklists(
    '2197-03-02 20:55:00+00'
  );
  if exists (
    select 1 from public.yacht_checklists where recurring_from = daily_id
  ) then
    raise exception 'A new day started before local midnight: %', result;
  end if;

  result := private.bluedeck_renew_recurring_checklists(
    '2197-03-02 21:05:00+00'
  );
  select * into child
  from public.yacht_checklists where recurring_from = daily_id;
  if child.recurrence_period is distinct from '2197-03-03'
    or child.due_date is distinct from '2197-03-03'::date
    or child.status is distinct from 'open'
  then
    raise exception 'Local midnight did not start the next day: % / %',
      result, child.recurrence_period;
  end if;

  -- 1 March 2197 is a Wednesday, so the next week starts on 6 March.
  if exists (
    select 1 from public.yacht_checklists where recurring_from = weekly_id
  ) then
    raise exception 'The first week was repeated.';
  end if;
  perform private.bluedeck_renew_recurring_checklists('2197-03-06 00:05:00+00');
  if (
    select count(*) from public.yacht_checklists
    where recurring_from = weekly_id
      and recurrence_period = to_char(date '2197-03-06', 'IYYY-"W"IW')
  ) <> 1 then
    raise exception 'The next week did not start.';
  end if;

  -- A long absence stops at 31 waiting lists instead of growing forever.
  for offset_days in 0..60 loop
    perform private.bluedeck_renew_recurring_checklists(
      '2197-03-07 12:00:00+00'::timestamptz + offset_days * interval '1 day'
    );
  end loop;
  if (
    select count(*) from public.yacht_checklists
    where recurring_from = daily_id and status = 'open'
  ) <> 31 then
    raise exception 'Unfinished lists were not capped.';
  end if;

  -- A yacht at its limit is skipped; the other yacht still gets its list.
  insert into public.yacht_checklists (
    id, yacht_id, title, department, checklist_type, assigned_to, items,
    status, recurrence_enabled, created_at
  )
  values (
    full_root_id, full_yacht_id, 'Daily on a full yacht', 'Deck', 'Deck',
    crew_id, '{"frequency":"Daily","tasks":["Wash deck"]}'::jsonb,
    'open', true, '2197-06-01 10:00:00+00'
  );
  insert into public.yacht_checklists (
    yacht_id, title, department, checklist_type, items, status
  )
  select
    full_yacht_id, 'Waiting list ' || number, 'Deck', 'Deck',
    '{"frequency":"One-time","tasks":["Test"]}'::jsonb, 'open'
  from generate_series(1, 249) as number;
  update public.yacht_checklists
  set status = 'completed', completed_at = now()
  where recurring_from = daily_id;

  result := private.bluedeck_renew_recurring_checklists(
    '2197-06-02 12:00:00+00'
  );
  if exists (
      select 1 from public.yacht_checklists
      where recurring_from = full_root_id
    )
    or not exists (
      select 1 from public.yacht_checklists
      where recurring_from = daily_id
        and recurrence_period = '2197-06-02'
    )
  then
    raise exception 'A full yacht blocked the renewal of another: %', result;
  end if;
end;
$test$;

rollback;
