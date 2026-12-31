-- Transactional check of what a yacht needs every day: equipment and its
-- maintenance, the stock, the logbook, expenses and hours of rest. Isolated
-- accounts and rows are rolled back at the end.

begin;

select set_config('request.jwt.claims', '{"role":"service_role"}', true);

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

create function pg_temp.keep(p_name text, p_value uuid) returns uuid
language sql as $$
  select set_config('care.' || p_name, p_value::text, true)::uuid;
$$;

create function pg_temp.kept(p_name text) returns uuid
language sql as $$
  select current_setting('care.' || p_name)::uuid;
$$;

create function pg_temp.account(p_role text, p_name text) returns uuid
language plpgsql as $$
declare
  person_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    person_id, 'authenticated', 'authenticated',
    'care-' || person_id || '@example.invalid', '', now(), '{}',
    jsonb_build_object('full_name', p_name), now(), now()
  );
  perform public.bluedeck_open_account(person_id);
  update public.profiles set role = p_role where id = person_id;
  return person_id;
end;
$$;

create function pg_temp.profile_of(p_person uuid) returns uuid
language sql as $$
  select id from public.crew_profiles where user_id = p_person;
$$;

-- Writes something new; the answer is "done" or the reason why not.
create function pg_temp.add(
  p_person uuid, p_kind text, p_record jsonb, p_id uuid default gen_random_uuid()
)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'done')
  from public.bluedeck_save_yacht_record(
    p_person, pg_temp.kept('yacht'), p_kind, p_id, true, p_record
  ) as answer;
$$;

create function pg_temp.change(
  p_person uuid, p_kind text, p_id uuid, p_change jsonb
)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'done')
  from public.bluedeck_save_yacht_record(
    p_person, pg_temp.kept('yacht'), p_kind, p_id, false, p_change
  ) as answer;
$$;

create function pg_temp.remove(p_person uuid, p_kind text, p_id uuid)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'done')
  from public.bluedeck_delete_yacht_record(
    p_person, pg_temp.kept('yacht'), p_kind, p_id
  ) as answer;
$$;

create function pg_temp.told(p_person uuid, p_kind text) returns jsonb
language sql as $$
  select coalesce(jsonb_agg(entry.facts order by entry.id), '[]')
  from private.bluedeck_notifications as entry
  where entry.user_id = p_person and entry.kind = p_kind;
$$;

select
  pg_temp.keep('captain', pg_temp.account('captain', 'Kaan Demir')),
  pg_temp.keep('engineer', pg_temp.account('crew', 'Elif Kaya')),
  pg_temp.keep('steward', pg_temp.account('crew', 'Mert Ay')),
  pg_temp.keep('stranger', pg_temp.account('captain', 'Somebody Else'));

select pg_temp.keep('yacht', gen_random_uuid()),
  pg_temp.keep('other', gen_random_uuid());
insert into public.yachts (id, name, owner_id)
values
  (pg_temp.kept('yacht'), 'M/Y Care', pg_temp.kept('captain')),
  (pg_temp.kept('other'), 'M/Y Other', pg_temp.kept('stranger'));
insert into public.yacht_crew_memberships (
  yacht_id, crew_profile_id, position, department, status
)
select
  pg_temp.kept('yacht'), pg_temp.profile_of(person.id), 'Crew', 'Engine', 'active'
from (
  values (pg_temp.kept('engineer')), (pg_temp.kept('steward'))
) as person (id);

-- Nobody but the functions touches the tables.
select pg_temp.expect(
  (
    select bool_and(
      place.relrowsecurity
      and not has_table_privilege('anon', place.oid, 'select')
      and not has_table_privilege('authenticated', place.oid, 'select')
      and has_table_privilege('service_role', place.oid, 'select')
      and not has_table_privilege('service_role', place.oid, 'insert')
      and not has_table_privilege('service_role', place.oid, 'update')
      and not has_table_privilege('service_role', place.oid, 'delete')
    ) and count(*) = 9
    from pg_class as place
    where place.oid = any (array[
      'public.yacht_equipment', 'public.yacht_services',
      'public.yacht_service_records', 'public.yacht_items',
      'public.yacht_item_changes', 'public.yacht_log_entries',
      'public.yacht_expenses', 'public.yacht_rest_days',
      'public.yacht_rest_months'
    ]::regclass[])
  ),
  'a table of the yacht is open'
);

-- 1. Equipment and maintenance

select pg_temp.keep('engine', gen_random_uuid()),
  pg_temp.keep('oil', gen_random_uuid()),
  pg_temp.keep('raft', gen_random_uuid());
select pg_temp.expect(
  pg_temp.add(
    pg_temp.kept('engineer'), 'equipment',
    '{"kind": "engine", "name": "Main engine", "hours": 1200, "hours_on": "2026-12-01"}',
    pg_temp.kept('engine')
  ) = 'done',
  'the crew adds equipment'
);
select pg_temp.expect(
  pg_temp.add(
    pg_temp.kept('engineer'), 'equipment', '{"kind": "engine", "name": "Twice"}',
    pg_temp.kept('engine')
  ) = 'done'
  and (select count(*) from public.yacht_equipment where yacht_id = pg_temp.kept('yacht')) = 1
  and (select name from public.yacht_equipment where id = pg_temp.kept('engine')) = 'Main engine',
  'sent once more it is the same record'
);
select pg_temp.expect(
  pg_temp.add(pg_temp.kept('stranger'), 'equipment', '{"kind": "engine", "name": "X"}') = 'not_found'
  and pg_temp.add(pg_temp.kept('captain'), 'anything', '{"name": "X"}') = 'not_found',
  'who is not on board, and what is no record, is not found'
);
-- Only the columns of the rule are written, whatever is sent.
select pg_temp.expect(
  pg_temp.change(
    pg_temp.kept('steward'), 'equipment', pg_temp.kept('engine'),
    jsonb_build_object(
      'maker', 'Volvo Penta', 'yacht_id', pg_temp.kept('other'),
      'created_by', pg_temp.kept('stranger'), 'id', gen_random_uuid()
    )
  ) = 'done',
  'everybody on board changes what is shared'
);
select pg_temp.expect(
  exists (
    select 1 from public.yacht_equipment
    where id = pg_temp.kept('engine')
      and yacht_id = pg_temp.kept('yacht')
      and maker = 'Volvo Penta'
      and hours = 1200
      and created_by = pg_temp.kept('engineer')
      and changed_by = pg_temp.kept('steward')
  ),
  'only what was sent is changed'
);

select pg_temp.expect(
  pg_temp.add(
    pg_temp.kept('engineer'), 'service',
    jsonb_build_object(
      'equipment_id', pg_temp.kept('engine'), 'title', 'Oil and filter',
      'every_months', 12, 'every_hours', 250,
      'last_done_on', '2026-06-30', 'last_done_hours', 1000,
      'assigned_to', pg_temp.profile_of(pg_temp.kept('engineer'))
    ),
    pg_temp.kept('oil')
  ) = 'done',
  'the crew adds a plan'
);
select pg_temp.expect(
  (
    select (next_due_on, next_due_hours) = ('2027-06-30'::date, 1250)
    from public.yacht_services where id = pg_temp.kept('oil')
  ),
  'the plan knows when it is due'
);
-- A machine of another yacht, and somebody who is not on board.
select pg_temp.expect(
  (
    select answer ->> 'reason' from public.bluedeck_save_yacht_record(
      pg_temp.kept('stranger'), pg_temp.kept('other'), 'service',
      gen_random_uuid(), true, jsonb_build_object(
        'equipment_id', pg_temp.kept('engine'), 'title', 'X', 'every_months', 1
      )
    ) as answer
  ) = 'not_found'
  and pg_temp.change(
    pg_temp.kept('captain'), 'service', pg_temp.kept('oil'),
    jsonb_build_object('assigned_to', pg_temp.profile_of(pg_temp.kept('stranger')))
  ) = 'person_left',
  'nothing reaches across yachts'
);

select pg_temp.expect(
  array(
    select private.bluedeck_service_state(next_on, next_hours, hours, every, '2027-01-01')
    from (values
      ('2026-12-31'::date, null::numeric, null::numeric, null::integer),
      ('2027-01-01', null, null, null),
      ('2027-01-31', null, null, null),
      ('2027-02-01', null, null, null),
      (null, 1250, 1250, 250),
      (null, 1250, 1225, 250),
      (null, 1250, 1224, 250),
      ('2027-08-01', 1250, 1300, 250),
      (null, null, 1200, 250),
      (null, 1250, null, 250)
    ) as service (next_on, next_hours, hours, every)
  ) = array[
    'late', 'soon', 'soon', 'later', 'late', 'soon', 'later', 'late',
    'unknown', 'unknown'
  ],
  'how a service stands'
);

-- The hour meter: only what has one is changed.
select pg_temp.expect(
  pg_temp.add(
    pg_temp.kept('captain'), 'equipment', '{"kind": "safety", "name": "Life raft"}',
    pg_temp.kept('raft')
  ) = 'done'
  and (
    public.bluedeck_set_running_hours(
      pg_temp.kept('steward'), pg_temp.kept('yacht'),
      jsonb_build_object(pg_temp.kept('engine'), 1230.5, pg_temp.kept('raft'), 5),
      '2026-12-20'
    ) ->> 'ok'
  )::boolean,
  'hours are written down'
);
select pg_temp.expect(
  (select (hours, hours_on) = (1230.5, '2026-12-20'::date) from public.yacht_equipment where id = pg_temp.kept('engine'))
  and (select hours is null from public.yacht_equipment where id = pg_temp.kept('raft'))
  and public.bluedeck_set_running_hours(
    pg_temp.kept('stranger'), pg_temp.kept('yacht'), '{}', '2026-12-20'
  ) ->> 'reason' = 'not_found',
  'a life raft has no hours'
);

-- What was done moves the plan on, and takes the meter along.
select pg_temp.keep('done', gen_random_uuid()), pg_temp.keep('older', gen_random_uuid());
select pg_temp.expect(
  pg_temp.add(
    pg_temp.kept('engineer'), 'service-record',
    jsonb_build_object(
      'equipment_id', pg_temp.kept('engine'), 'service_id', pg_temp.kept('oil'),
      'title', 'Oil and filter', 'done_on', '2026-12-28', 'hours', 1248
    ),
    pg_temp.kept('done')
  ) = 'done',
  'a service is written down'
);
select pg_temp.expect(
  (
    select (last_done_on, last_done_hours, next_due_on, next_due_hours)
      = ('2026-12-28'::date, 1248, '2027-12-28'::date, 1498)
    from public.yacht_services where id = pg_temp.kept('oil')
  )
  and (select hours from public.yacht_equipment where id = pg_temp.kept('engine')) = 1248,
  'the plan and the meter follow'
);
select pg_temp.add(
  pg_temp.kept('engineer'), 'service-record',
  jsonb_build_object(
    'equipment_id', pg_temp.kept('engine'), 'service_id', pg_temp.kept('oil'),
    'title', 'Oil and filter', 'done_on', '2025-06-01', 'hours', 800
  ),
  pg_temp.kept('older')
);
select pg_temp.expect(
  (select last_done_on from public.yacht_services where id = pg_temp.kept('oil')) = '2026-12-28'
  and (select hours from public.yacht_equipment where id = pg_temp.kept('engine')) = 1248,
  'what was done long ago does not turn the plan back'
);
-- Not shared: only the writer and the captain.
select pg_temp.expect(
  pg_temp.change(pg_temp.kept('steward'), 'service-record', pg_temp.kept('done'), '{"details": "X"}') = 'not_allowed'
  and pg_temp.remove(pg_temp.kept('steward'), 'service-record', pg_temp.kept('done')) = 'not_allowed'
  and pg_temp.change(pg_temp.kept('captain'), 'service-record', pg_temp.kept('done'), '{"done_on": "2026-12-27"}') = 'done',
  'a record belongs to its writer and the captain'
);
select pg_temp.expect(
  (select last_done_on from public.yacht_services where id = pg_temp.kept('oil')) = '2026-12-27',
  'a corrected record corrects the plan'
);
select pg_temp.expect(
  pg_temp.remove(pg_temp.kept('engineer'), 'service-record', pg_temp.kept('done')) = 'done',
  'the writer deletes it'
);
select pg_temp.expect(
  (select last_done_on from public.yacht_services where id = pg_temp.kept('oil')) = '2025-06-01',
  'without it the plan goes back to the record before'
);

-- 2. The stock

select pg_temp.keep('filter', gen_random_uuid()), pg_temp.keep('used', gen_random_uuid());
select pg_temp.expect(
  pg_temp.add(
    pg_temp.kept('steward'), 'item',
    jsonb_build_object(
      'name', 'Oil filter', 'category', 'spares', 'quantity', 4, 'minimum', 2,
      'to_buy', 3, 'equipment_id', pg_temp.kept('engine')
    ),
    pg_temp.kept('filter')
  ) = 'done',
  'an item is added'
);
create function pg_temp.stock(p_person uuid, p_id uuid, p_kind text, p_amount numeric)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', concat_ws('/', answer ->> 'quantity', answer ->> 'toBuy'))
  from public.bluedeck_change_stock(
    p_person, pg_temp.kept('yacht'), pg_temp.kept('filter'), p_id, p_kind, p_amount
  ) as answer;
$$;
select pg_temp.expect(
  pg_temp.stock(pg_temp.kept('engineer'), pg_temp.kept('used'), 'used', 1) = '3.00/3.00',
  'one is used'
);
select pg_temp.expect(
  pg_temp.stock(pg_temp.kept('engineer'), pg_temp.kept('used'), 'used', 1) = '3.00/3.00'
  and pg_temp.stock(pg_temp.kept('stranger'), gen_random_uuid(), 'used', 1) = 'not_found',
  'sent once more it is counted once'
);
select pg_temp.expect(pg_temp.stock(pg_temp.kept('engineer'), gen_random_uuid(), 'used', 9) = '0.00/3.00', 'there is never less than nothing');
select pg_temp.expect(pg_temp.stock(pg_temp.kept('steward'), gen_random_uuid(), 'added', 5) = '5.00/0.00', 'what was bought leaves the list');
select pg_temp.expect(pg_temp.stock(pg_temp.kept('steward'), gen_random_uuid(), 'counted', 2.5) = '2.50/0.00', 'what was counted is so');
select pg_temp.expect(
  (select count(*) from public.yacht_item_changes where item_id = pg_temp.kept('filter')) = 4
  and pg_temp.change(pg_temp.kept('captain'), 'item', pg_temp.kept('filter'), '{"quantity": 99, "place": "Engine room"}') = 'done',
  'every change of the stock is kept'
);
select pg_temp.expect(
  (select (quantity, place) = (2.5, 'Engine room') from public.yacht_items where id = pg_temp.kept('filter')),
  'the stock only changes by what is used, added and counted'
);

-- 3. Logbook and expenses

select pg_temp.keep('trip', gen_random_uuid()), pg_temp.keep('bill', gen_random_uuid());
select pg_temp.expect(
  pg_temp.add(
    pg_temp.kept('steward'), 'log',
    jsonb_build_object(
      'kind', 'voyage', 'day', '2026-12-29', 'starts_at', '08:30', 'ends_at', '14:10',
      'from_place', 'Göcek', 'to_place', 'Marmaris', 'distance', 42.5,
      'taking_part', jsonb_build_array(pg_temp.profile_of(pg_temp.kept('engineer'))),
      'engine_hours', jsonb_build_array(jsonb_build_object('id', pg_temp.kept('engine'), 'name', 'Main engine', 'hours', 1254.5))
    ),
    pg_temp.kept('trip')
  ) = 'done',
  'a voyage is written down'
);
select pg_temp.expect(
  (select hours from public.yacht_equipment where id = pg_temp.kept('engine')) = 1254.5
  and (select (starts_at, distance) = ('08:30'::time, 42.5) from public.yacht_log_entries where id = pg_temp.kept('trip')),
  'the meter follows'
);
select pg_temp.expect(
  pg_temp.change(pg_temp.kept('engineer'), 'log', pg_temp.kept('trip'), '{"distance": 1}') = 'not_allowed'
  and pg_temp.change(pg_temp.kept('captain'), 'log', pg_temp.kept('trip'), '{"distance": 43}') = 'done'
  and pg_temp.add(
    pg_temp.kept('steward'), 'expense',
    '{"day": "2026-12-29", "amount": 120.5, "currency": "EUR", "category": "marina"}',
    pg_temp.kept('bill')
  ) = 'done'
  and pg_temp.change(pg_temp.kept('engineer'), 'expense', pg_temp.kept('bill'), '{"amount": 1}') = 'not_allowed',
  'an entry belongs to its writer and the captain'
);

-- A slip of the pen does not stay in the hour meter.
create function pg_temp.reading(p_hours numeric) returns jsonb
language sql as $$
  select jsonb_build_object('engine_hours', jsonb_build_array(jsonb_build_object(
    'id', pg_temp.kept('engine'), 'name', 'Main engine', 'hours', p_hours
  )));
$$;
create function pg_temp.meter() returns numeric
language sql as $$
  select hours from public.yacht_equipment where id = pg_temp.kept('engine');
$$;
select pg_temp.keep('slip', gen_random_uuid());
select pg_temp.add(
  pg_temp.kept('steward'), 'log',
  '{"kind": "voyage", "day": "2026-12-30"}' || pg_temp.reading(12600), pg_temp.kept('slip')
);
select pg_temp.expect(pg_temp.meter() = 12600, 'a reading raises the meter');
select pg_temp.change(pg_temp.kept('steward'), 'log', pg_temp.kept('slip'), pg_temp.reading(1260));
select pg_temp.expect(pg_temp.meter() = 1260, 'a corrected reading corrects the meter');
select pg_temp.remove(pg_temp.kept('steward'), 'log', pg_temp.kept('slip'));
select pg_temp.expect(pg_temp.meter() = 1254.5, 'without it the reading before counts');

-- After a new meter nothing brings the old hours back.
select pg_temp.keep('old', gen_random_uuid()), pg_temp.keep('oldplan', gen_random_uuid());
select pg_temp.add(
  pg_temp.kept('engineer'), 'service',
  jsonb_build_object('equipment_id', pg_temp.kept('engine'), 'title', 'Belts', 'every_months', 6),
  pg_temp.kept('oldplan')
);
select pg_temp.add(
  pg_temp.kept('engineer'), 'service-record',
  jsonb_build_object(
    'equipment_id', pg_temp.kept('engine'), 'service_id', pg_temp.kept('oldplan'),
    'title', 'Belts', 'done_on', '2026-12-30', 'hours', 1255
  ),
  pg_temp.kept('old')
);
select pg_temp.change(pg_temp.kept('captain'), 'equipment', pg_temp.kept('engine'), '{"hours": 10, "hours_on": "2026-12-31"}');
select pg_temp.change(pg_temp.kept('engineer'), 'service-record', pg_temp.kept('old'), '{"details": "Both belts"}');
select pg_temp.remove(pg_temp.kept('engineer'), 'service', pg_temp.kept('oldplan'));
select pg_temp.expect(pg_temp.meter() = 10, 'the new meter stays as it is');
select pg_temp.remove(pg_temp.kept('engineer'), 'service-record', pg_temp.kept('old'));
select pg_temp.expect(pg_temp.meter() = 10, 'also without the old record');
select pg_temp.change(pg_temp.kept('captain'), 'equipment', pg_temp.kept('engine'), '{"hours": 1254.5, "hours_on": "2026-12-29"}');

-- Photos: everybody on board, but to an expense only its writer and the captain.
create function pg_temp.photo(p_person uuid, p_kind text, p_record uuid, p_id uuid default gen_random_uuid(), p_stored boolean default true)
returns text
language plpgsql as $$
begin
  if p_stored then
    insert into storage.objects (bucket_id, name, metadata)
    values ('yacht-records', pg_temp.kept('yacht') || '/' || p_id || '.webp', '{"size": 1000}')
    on conflict do nothing;
  end if;
  return (
    select coalesce(answer ->> 'reason', 'done')
    from public.bluedeck_attach_photo(
      p_person, pg_temp.kept('yacht'), p_id, p_kind, p_record, 'before'
    ) as answer
  );
end;
$$;
select pg_temp.keep('receipt', gen_random_uuid());
select pg_temp.expect(
  pg_temp.photo(pg_temp.kept('engineer'), 'equipment', pg_temp.kept('engine')) = 'done'
  and pg_temp.photo(pg_temp.kept('engineer'), 'log', pg_temp.kept('trip')) = 'done'
  and pg_temp.photo(pg_temp.kept('engineer'), 'item', pg_temp.kept('filter')) = 'done'
  and pg_temp.photo(pg_temp.kept('engineer'), 'service-record', pg_temp.kept('older')) = 'done'
  and pg_temp.photo(pg_temp.kept('engineer'), 'expense', pg_temp.kept('bill')) = 'not_allowed'
  and pg_temp.photo(pg_temp.kept('steward'), 'expense', pg_temp.kept('bill'), pg_temp.kept('receipt')) = 'done'
  and pg_temp.photo(pg_temp.kept('steward'), 'expense', pg_temp.kept('bill'), pg_temp.kept('receipt')) = 'done'
  and pg_temp.photo(pg_temp.kept('steward'), 'expense', pg_temp.kept('bill'), gen_random_uuid(), false) = 'file_missing'
  and pg_temp.photo(pg_temp.kept('stranger'), 'log', pg_temp.kept('trip')) = 'not_found'
  and pg_temp.photo(pg_temp.kept('engineer'), 'service', pg_temp.kept('oil')) = 'not_found',
  'photos go where they belong'
);
select pg_temp.expect(
  (select count(*) from public.yacht_record_photos where yacht_id = pg_temp.kept('yacht')) = 5
  and pg_temp.remove(pg_temp.kept('steward'), 'expense', pg_temp.kept('bill')) = 'done',
  'a photo that was sent twice is one photo'
);
select pg_temp.expect(
  exists (
    select 1 from private.bluedeck_storage_deletion_queue
    where object_name = pg_temp.kept('yacht') || '/' || pg_temp.kept('receipt') || '.webp'
  ),
  'with the record its photo goes'
);

-- 4. Hours of rest

create function pg_temp.rest(p_person uuid, p_whose uuid, p_days jsonb) returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'done')
  from public.bluedeck_save_rest_days(
    p_person, pg_temp.kept('yacht'), pg_temp.profile_of(p_whose), p_days
  ) as answer;
$$;
create function pg_temp.agree(p_person uuid, p_whose uuid) returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'done')
  from public.bluedeck_agree_to_rest_month(
    p_person, pg_temp.kept('yacht'), pg_temp.profile_of(p_whose), '2026-12-01'
  ) as answer;
$$;
select pg_temp.expect(
  pg_temp.rest(
    pg_temp.kept('engineer'), pg_temp.kept('engineer'),
    jsonb_build_array(
      jsonb_build_object('day', '2026-12-29', 'work', repeat('0', 16) || repeat('1', 16) || repeat('0', 16)),
      jsonb_build_object('day', '2026-12-30', 'work', repeat('0', 48), 'note', ' Day off ')
    )
  ) = 'done'
  and pg_temp.rest(
    pg_temp.kept('steward'), pg_temp.kept('engineer'),
    jsonb_build_array(jsonb_build_object('day', '2026-12-29', 'work', repeat('0', 48)))
  ) = 'not_allowed'
  and pg_temp.rest(
    pg_temp.kept('captain'), pg_temp.kept('stranger'),
    jsonb_build_array(jsonb_build_object('day', '2026-12-29', 'work', repeat('0', 48)))
  ) = 'not_found',
  'everybody writes the own hours'
);
select pg_temp.expect(
  pg_temp.agree(pg_temp.kept('steward'), pg_temp.kept('engineer')) = 'not_allowed'
  and pg_temp.agree(pg_temp.kept('steward'), pg_temp.kept('steward')) = 'not_found'
  and pg_temp.agree(pg_temp.kept('engineer'), pg_temp.kept('engineer')) = 'done'
  and pg_temp.agree(pg_temp.kept('captain'), pg_temp.kept('engineer')) = 'done',
  'both sides agree to a month that has hours'
);
select pg_temp.expect(
  (
    select confirmed_at is not null and approved_at is not null
      and approved_by = pg_temp.kept('captain')
    from public.yacht_rest_months where yacht_id = pg_temp.kept('yacht')
  ),
  'both are kept'
);
-- The same day once more changes nothing; other hours take the consent back.
select pg_temp.rest(
  pg_temp.kept('engineer'), pg_temp.kept('engineer'),
  jsonb_build_array(jsonb_build_object('day', '2026-12-30', 'work', repeat('0', 48), 'note', 'Day off'))
);
select pg_temp.expect(
  (select count(*) from public.yacht_rest_months where yacht_id = pg_temp.kept('yacht')) = 1,
  'nothing changed, the month stays agreed'
);
select pg_temp.rest(
  pg_temp.kept('captain'), pg_temp.kept('engineer'),
  jsonb_build_array(jsonb_build_object('day', '2026-12-30', 'work', '1' || repeat('0', 47)))
);
select pg_temp.expect(
  (select count(*) from public.yacht_rest_months where yacht_id = pg_temp.kept('yacht')) = 0
  and (
    select changed_by from public.yacht_rest_days
    where day = '2026-12-30' and yacht_id = pg_temp.kept('yacht')
  ) = pg_temp.kept('captain'),
  'a changed day has to be agreed to again'
);

-- 5. What is due: the captain and whoever the service is given to, once.
select pg_temp.change(pg_temp.kept('captain'), 'item', pg_temp.kept('filter'), '{"expires_on": "2027-01-20"}');
select private.bluedeck_note_what_is_due('2027-01-01');
select pg_temp.expect(
  jsonb_array_length(pg_temp.told(pg_temp.kept('captain'), 'maintenance_due')) = 1
  and pg_temp.told(pg_temp.kept('captain'), 'maintenance_due') -> 0 @>
    '{"title": "Oil and filter", "equipment": "Main engine", "count": 1, "late": 1, "yacht": "M/Y Care"}'
  and jsonb_array_length(pg_temp.told(pg_temp.kept('engineer'), 'maintenance_due')) = 1
  and jsonb_array_length(pg_temp.told(pg_temp.kept('steward'), 'maintenance_due')) = 0
  and pg_temp.told(pg_temp.kept('captain'), 'stock_expiring') -> 0 @>
    '{"item": "Oil filter", "count": 1, "day": "2027-01-20"}',
  'who has to know is told'
);
delete from private.bluedeck_notifications where user_id in (pg_temp.kept('captain'), pg_temp.kept('engineer'));
select private.bluedeck_note_what_is_due('2027-01-02');
select pg_temp.expect(
  pg_temp.told(pg_temp.kept('captain'), 'maintenance_due') = '[]'
  and pg_temp.told(pg_temp.kept('captain'), 'stock_expiring') = '[]',
  'nobody hears the same twice'
);
select private.bluedeck_note_what_is_due('2027-01-20');
select pg_temp.expect(
  jsonb_array_length(pg_temp.told(pg_temp.kept('captain'), 'stock_expiring')) = 1,
  'on the last day once more'
);

-- 6. The copy of the own data, retention, leaving and deleting.
select pg_temp.expect(
  (
    select copied -> 'maintenance' -> 0 ->> 'equipment' = 'Main engine'
      and copied -> 'hoursOfRest' -> 0 ->> 'yacht' = 'M/Y Care'
      and jsonb_array_length(copied -> 'hoursOfRest') = 2
      and copied -> 'logEntries' -> 0 ->> 'toPlace' = 'Marmaris'
      and not (copied -> 'logEntries' -> 0 ->> 'description' is not null)
      and jsonb_array_length(copied -> 'stockChanges') = 2
      and jsonb_array_length(copied -> 'yachtPhotos') = 4
    from public.bluedeck_export_account(pg_temp.kept('engineer')) as copied
  ),
  'the copy has what this person did'
);
update public.yacht_rest_days set day = current_date - 1200
where yacht_id = pg_temp.kept('yacht') and day = '2026-12-29';
update public.yacht_item_changes set created_at = now() - interval '3 years'
where id = pg_temp.kept('used');
select private.bluedeck_purge_yacht_and_account_records();
select pg_temp.expect(
  (select count(*) from public.yacht_rest_days where yacht_id = pg_temp.kept('yacht')) = 1
  and not exists (select 1 from public.yacht_item_changes where id = pg_temp.kept('used')),
  'old hours and old changes of the stock go'
);
update public.yacht_crew_memberships set status = 'left'
where yacht_id = pg_temp.kept('yacht')
  and crew_profile_id = pg_temp.profile_of(pg_temp.kept('engineer'));
select pg_temp.expect(
  (select assigned_to is null from public.yacht_services where id = pg_temp.kept('oil'))
  and pg_temp.rest(
    pg_temp.kept('engineer'), pg_temp.kept('engineer'),
    jsonb_build_array(jsonb_build_object('day', '2026-12-30', 'work', repeat('0', 48)))
  ) = 'not_found'
  and pg_temp.rest(
    pg_temp.kept('captain'), pg_temp.kept('engineer'),
    jsonb_build_array(jsonb_build_object('day', '2026-12-30', 'work', repeat('0', 48)))
  ) = 'done',
  'whoever left does nothing here any more; the captain can still put it right'
);
select pg_temp.expect(
  pg_temp.remove(pg_temp.kept('steward'), 'equipment', pg_temp.kept('engine')) = 'not_allowed'
  and pg_temp.remove(pg_temp.kept('captain'), 'equipment', pg_temp.kept('engine')) = 'done',
  'the captain deletes'
);
select pg_temp.expect(
  not exists (select 1 from public.yacht_services where yacht_id = pg_temp.kept('yacht'))
  and not exists (select 1 from public.yacht_service_records where yacht_id = pg_temp.kept('yacht'))
  and (select equipment_id is null from public.yacht_items where id = pg_temp.kept('filter')),
  'with a machine its services go, its spare parts stay'
);
select private.bluedeck_remove_yacht(pg_temp.kept('yacht'));
select pg_temp.expect(
  not exists (select 1 from public.yacht_items where yacht_id = pg_temp.kept('yacht'))
  and not exists (select 1 from public.yacht_log_entries where yacht_id = pg_temp.kept('yacht'))
  and not exists (select 1 from public.yacht_rest_days where yacht_id = pg_temp.kept('yacht'))
  and not exists (select 1 from public.yacht_record_photos where yacht_id = pg_temp.kept('yacht')),
  'with the yacht everything goes'
);

rollback;
