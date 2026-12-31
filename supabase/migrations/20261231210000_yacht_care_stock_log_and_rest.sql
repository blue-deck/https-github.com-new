-- What a yacht needs every day, shared by everybody on board.
--
-- 1. Equipment with its running hours, service plans and what was done.
-- 2. The stock on board, and what has to be bought.
-- 3. The logbook, and what was spent.
-- 4. Hours of rest.
-- 5. One way to write, change and delete all of these, and their photos.
-- 6. Who is told what, how long it stays, leaving, and the copy of the data.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2027-01-08', true);

-- 1. Equipment and its maintenance -------------------------------------------

create table public.yacht_equipment (
  id uuid primary key,
  yacht_id uuid not null references public.yachts (id) on delete cascade,
  kind text not null check (
    kind in (
      'engine', 'generator', 'gearbox', 'electrical', 'water', 'climate',
      'navigation', 'safety', 'anchoring', 'tender', 'rigging', 'hull',
      'galley', 'other'
    )
  ),
  name text not null check (
    btrim(name) <> '' and char_length(name) <= 120
  ),
  maker text not null default '' check (char_length(maker) <= 80),
  model text not null default '' check (char_length(model) <= 80),
  serial_number text not null default '' check (char_length(serial_number) <= 80),
  place text not null default '' check (char_length(place) <= 80),
  details text not null default '' check (char_length(details) <= 2000),
  -- What its hour meter shows, and since when; null for what has no meter.
  hours numeric(8, 1) check (hours >= 0),
  hours_on date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default statement_timestamp(),
  unique (yacht_id, id)
);

-- What has to be done to it again and again.
create table public.yacht_services (
  id uuid primary key,
  yacht_id uuid not null,
  equipment_id uuid not null,
  title text not null check (
    btrim(title) <> '' and char_length(title) <= 160
  ),
  details text not null default '' check (char_length(details) <= 4000),
  every_months smallint check (every_months between 1 and 240),
  every_hours integer check (every_hours between 1 and 50000),
  last_done_on date,
  last_done_hours numeric(8, 1) check (last_done_hours >= 0),
  next_due_on date generated always as (
    (last_done_on + make_interval(months => every_months))::date
  ) stored,
  next_due_hours numeric(9, 1) generated always as (
    last_done_hours + every_hours
  ) stored,
  assigned_to uuid references public.crew_profiles (id) on delete set null,
  -- What somebody was told about it last, so that nobody hears it twice.
  told_for text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default statement_timestamp(),
  check (num_nonnulls(every_months, every_hours) > 0),
  unique (yacht_id, id),
  foreign key (yacht_id, equipment_id)
    references public.yacht_equipment (yacht_id, id) on delete cascade
);
create index yacht_services_equipment_id_idx
on public.yacht_services (yacht_id, equipment_id);
create index yacht_services_assigned_to_idx
on public.yacht_services (assigned_to) where assigned_to is not null;

-- What was done. It stays when the plan behind it goes.
create table public.yacht_service_records (
  id uuid primary key,
  yacht_id uuid not null,
  equipment_id uuid not null,
  service_id uuid,
  title text not null check (
    btrim(title) <> '' and char_length(title) <= 160
  ),
  done_on date not null,
  hours numeric(8, 1) check (hours >= 0),
  -- Somebody from outside, such as a workshop.
  worker text not null default '' check (char_length(worker) <= 120),
  details text not null default '' check (char_length(details) <= 4000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default statement_timestamp(),
  foreign key (yacht_id, equipment_id)
    references public.yacht_equipment (yacht_id, id) on delete cascade,
  foreign key (yacht_id, service_id)
    references public.yacht_services (yacht_id, id)
    on delete set null (service_id)
);
create index yacht_service_records_yacht_id_idx
on public.yacht_service_records (yacht_id, done_on desc);
create index yacht_service_records_equipment_id_idx
on public.yacht_service_records (yacht_id, equipment_id, done_on desc);
create index yacht_service_records_service_id_idx
on public.yacht_service_records (yacht_id, service_id)
where service_id is not null;

-- A reading of an hour meter was corrected, or its record is gone. Only when
-- the meter still shows just this reading does it go along: to the corrected
-- one, or to the latest one that is left.
create function private.bluedeck_take_back_hours(p_equipment_id uuid, p_day date, p_hours numeric, p_corrected numeric)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  update public.yacht_equipment as machine
  set hours = coalesce(p_corrected, latest.hours, machine.hours),
      hours_on = case
        when p_corrected is null then coalesce(latest.day, machine.hours_on)
        else machine.hours_on
      end
  from (select 1) as once
  left join lateral (
    select reading.day, reading.hours
    from (
      select done.done_on as day, done.hours
      from public.yacht_service_records as done
      where done.equipment_id = p_equipment_id
        and done.hours is not null
      union all
      select coalesce(entry.ends_on, entry.day), shown.hours
      from public.yacht_log_entries as entry
      cross join lateral jsonb_to_recordset(entry.engine_hours)
        as shown (id uuid, hours numeric)
      where entry.yacht_id = (
          select own.yacht_id
          from public.yacht_equipment as own
          where own.id = p_equipment_id
        )
        and shown.id = p_equipment_id
    ) as reading
    where reading.hours < p_hours
    order by reading.day desc, reading.hours desc
    limit 1
  ) as latest on true
  where machine.id = p_equipment_id
    and machine.hours = p_hours
    and machine.hours_on = p_day;
end;
$function$;

-- The plan follows what was really done, also when a record is corrected or
-- deleted again, and so does the hour meter. Other changes, such as a plan or
-- an account that goes, leave both as they are.
create function private.bluedeck_follow_service_record()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'UPDATE' and (new.done_on, new.hours, new.service_id)
    is not distinct from (old.done_on, old.hours, old.service_id)
  then
    return null;
  end if;
  if tg_op <> 'INSERT' then
    -- The plan stood on this record: it goes back to the one before.
    update public.yacht_services as service
    set last_done_on = latest.done_on,
        last_done_hours = latest.hours
    from (select 1) as once
    left join lateral (
      select done.done_on, done.hours
      from public.yacht_service_records as done
      where done.yacht_id = old.yacht_id
        and done.service_id = old.service_id
      order by done.done_on desc, done.created_at desc
      limit 1
    ) as latest on true
    where service.id = old.service_id
      and service.last_done_on = old.done_on;
    if tg_op = 'DELETE' or new.hours is distinct from old.hours then
      perform private.bluedeck_take_back_hours(
        old.equipment_id, old.done_on, old.hours,
        case when tg_op = 'UPDATE' then new.hours end
      );
    end if;
  end if;
  if tg_op <> 'DELETE' then
    update public.yacht_services as service
    set last_done_on = new.done_on,
        last_done_hours = new.hours
    where service.id = new.service_id
      -- What was done long ago is written down later without moving the plan.
      and new.done_on >= coalesce(service.last_done_on, new.done_on);
    if tg_op = 'INSERT' or new.hours is distinct from old.hours then
      update public.yacht_equipment as machine
      set hours = new.hours,
          hours_on = new.done_on
      where machine.id = new.equipment_id
        and new.hours > machine.hours
        -- An older reading can come from a meter that was replaced since.
        and new.done_on >= coalesce(machine.hours_on, new.done_on);
    end if;
  end if;
  return null;
end;
$function$;
create trigger yacht_service_records_follow
after insert or update or delete on public.yacht_service_records
for each row execute function private.bluedeck_follow_service_record();

-- How a service stands: late, soon, later, or unknown while nobody has said
-- when it was done last. The site counts in the same way (yachtCare.ts).
create function private.bluedeck_service_state(p_next_on date, p_next_hours numeric, p_hours numeric, p_every_hours integer, p_today date)
returns text
language sql
immutable
set search_path to ''
as $function$
  select case
    when p_next_on < p_today or p_hours >= p_next_hours then 'late'
    when p_next_on <= p_today + 30
      or p_next_hours - p_hours <= greatest(10, p_every_hours * 0.1)
    then 'soon'
    when p_next_on is null and (p_next_hours is null or p_hours is null)
    then 'unknown'
    else 'later'
  end;
$function$;

-- 2. The stock on board ------------------------------------------------------

create table public.yacht_items (
  id uuid primary key,
  yacht_id uuid not null references public.yachts (id) on delete cascade,
  name text not null check (
    btrim(name) <> '' and char_length(name) <= 120
  ),
  category text not null check (
    category in (
      'spares', 'consumables', 'safety', 'medical', 'tools', 'deck',
      'cleaning', 'galley', 'provisions', 'drinks', 'guests', 'other'
    )
  ),
  place text not null default '' check (char_length(place) <= 80),
  unit text not null default 'piece' check (
    unit in (
      'piece', 'pack', 'box', 'bottle', 'can', 'set', 'pair', 'litre',
      'kilo', 'metre', 'roll'
    )
  ),
  quantity numeric(9, 2) not null default 0 check (quantity >= 0),
  -- With less than this on board it stands on the shopping list.
  minimum numeric(9, 2) check (minimum > 0),
  -- What somebody wants to have bought besides.
  to_buy numeric(9, 2) not null default 0 check (to_buy >= 0),
  part_number text not null default '' check (char_length(part_number) <= 80),
  supplier text not null default '' check (char_length(supplier) <= 120),
  expires_on date,
  details text not null default '' check (char_length(details) <= 2000),
  -- The machine a spare part belongs to.
  equipment_id uuid,
  told_for text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default statement_timestamp(),
  foreign key (yacht_id, equipment_id)
    references public.yacht_equipment (yacht_id, id)
    on delete set null (equipment_id)
);
create index yacht_items_yacht_id_idx on public.yacht_items (yacht_id);
create index yacht_items_equipment_id_idx
on public.yacht_items (yacht_id, equipment_id) where equipment_id is not null;

-- What was taken, added and counted.
create table public.yacht_item_changes (
  id uuid primary key,
  item_id uuid not null references public.yacht_items (id) on delete cascade,
  kind text not null check (kind in ('used', 'added', 'counted')),
  amount numeric(9, 2) not null check (amount >= 0),
  -- What there was afterwards.
  quantity numeric(9, 2) not null check (quantity >= 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index yacht_item_changes_item_id_idx
on public.yacht_item_changes (item_id, created_at desc);
create index yacht_item_changes_created_at_idx
on public.yacht_item_changes (created_at);
create index yacht_item_changes_created_by_idx
on public.yacht_item_changes (created_by) where created_by is not null;

-- 3. The logbook, and what was spent -----------------------------------------

create table public.yacht_log_entries (
  id uuid primary key,
  yacht_id uuid not null references public.yachts (id) on delete cascade,
  kind text not null check (
    kind in ('voyage', 'fuel', 'drill', 'incident', 'note')
  ),
  -- Days and times as the clock on board shows them.
  day date not null,
  starts_at time,
  ends_on date,
  ends_at time,
  from_place text not null default '' check (char_length(from_place) <= 120),
  to_place text not null default '' check (char_length(to_place) <= 120),
  -- Nautical miles.
  distance numeric(7, 1) check (distance >= 0),
  people smallint check (people between 0 and 999),
  -- Beaufort, the direction it comes from, and the Douglas sea scale.
  wind smallint check (wind between 0 and 12),
  wind_from text not null default '' check (
    wind_from in ('', 'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW')
  ),
  sea smallint check (sea between 0 and 9),
  -- Litres taken on board.
  fuel numeric(9, 1) check (fuel >= 0),
  water numeric(9, 1) check (water >= 0),
  drill text not null default '' check (
    drill in (
      '', 'fire', 'abandon_ship', 'man_overboard', 'first_aid', 'steering',
      'pollution', 'security', 'other'
    )
  ),
  -- Crew profiles; a name that is gone is not kept here.
  taking_part uuid[] not null default '{}' check (
    cardinality(taking_part) <= 100
  ),
  -- What the hour meters showed: [{"id", "name", "hours"}].
  engine_hours jsonb not null default '[]' check (
    jsonb_typeof(engine_hours) = 'array'
    and octet_length(engine_hours::text) <= 6000
  ),
  details text not null default '' check (char_length(details) <= 4000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default statement_timestamp(),
  check (ends_on is null or ends_on >= day)
);
create index yacht_log_entries_yacht_id_idx
on public.yacht_log_entries (yacht_id, day desc);

create function private.bluedeck_follow_log_entry()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  before jsonb := '[]';
  after jsonb := '[]';
begin
  if tg_op <> 'INSERT' then
    before := old.engine_hours;
  end if;
  if tg_op <> 'DELETE' then
    after := new.engine_hours;
  end if;
  if tg_op <> 'INSERT' then
    perform private.bluedeck_take_back_hours(
      earlier.id, coalesce(old.ends_on, old.day), earlier.hours, later.hours
    )
    from jsonb_to_recordset(before) as earlier (id uuid, hours numeric)
    left join jsonb_to_recordset(after) as later (id uuid, hours numeric)
      on later.id = earlier.id
    where later.hours is distinct from earlier.hours;
  end if;
  if tg_op <> 'DELETE' then
    update public.yacht_equipment as machine
    set hours = later.hours,
        hours_on = coalesce(new.ends_on, new.day)
    from jsonb_to_recordset(after) as later (id uuid, hours numeric)
    left join jsonb_to_recordset(before) as earlier (id uuid, hours numeric)
      on earlier.id = later.id
    where machine.yacht_id = new.yacht_id
      and machine.id = later.id
      and later.hours is distinct from earlier.hours
      and later.hours > machine.hours
      and coalesce(new.ends_on, new.day)
        >= coalesce(machine.hours_on, coalesce(new.ends_on, new.day));
  end if;
  return null;
end;
$function$;
create trigger yacht_log_entries_follow
after insert or update of engine_hours or delete on public.yacht_log_entries
for each row execute function private.bluedeck_follow_log_entry();

create table public.yacht_expenses (
  id uuid primary key,
  yacht_id uuid not null references public.yachts (id) on delete cascade,
  day date not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  category text not null check (
    category in (
      'fuel', 'provisions', 'marina', 'maintenance', 'crew', 'guests',
      'agent', 'transport', 'communication', 'other'
    )
  ),
  supplier text not null default '' check (char_length(supplier) <= 120),
  paid_with text not null default '' check (
    paid_with in ('', 'card', 'cash', 'transfer', 'own')
  ),
  details text not null default '' check (char_length(details) <= 2000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default statement_timestamp(),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default statement_timestamp()
);
create index yacht_expenses_yacht_id_idx
on public.yacht_expenses (yacht_id, day desc);

-- 4. Hours of rest -----------------------------------------------------------

-- One day of one person: a mark for every half hour from midnight, 1 for work
-- and 0 for rest.
create table public.yacht_rest_days (
  yacht_id uuid not null references public.yachts (id) on delete cascade,
  crew_profile_id uuid not null
    references public.crew_profiles (id) on delete cascade,
  day date not null,
  work text not null check (work ~ '^[01]{48}$'),
  note text not null default '' check (char_length(note) <= 500),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default statement_timestamp(),
  primary key (yacht_id, crew_profile_id, day)
);
create index yacht_rest_days_crew_profile_id_idx
on public.yacht_rest_days (crew_profile_id);
create index yacht_rest_days_day_idx on public.yacht_rest_days (day);

-- Both sides agree to a month. A later change of a day takes that back.
create table public.yacht_rest_months (
  yacht_id uuid not null references public.yachts (id) on delete cascade,
  crew_profile_id uuid not null
    references public.crew_profiles (id) on delete cascade,
  month date not null check (month = date_trunc('month', month)::date),
  confirmed_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references auth.users (id) on delete set null,
  primary key (yacht_id, crew_profile_id, month)
);
create index yacht_rest_months_crew_profile_id_idx
on public.yacht_rest_months (crew_profile_id);
create index yacht_rest_months_approved_by_idx
on public.yacht_rest_months (approved_by) where approved_by is not null;

-- When an account goes, its marks are found without reading everything.
create index yacht_equipment_created_by_idx
on public.yacht_equipment (created_by) where created_by is not null;
create index yacht_equipment_changed_by_idx
on public.yacht_equipment (changed_by) where changed_by is not null;
create index yacht_services_created_by_idx
on public.yacht_services (created_by) where created_by is not null;
create index yacht_services_changed_by_idx
on public.yacht_services (changed_by) where changed_by is not null;
create index yacht_service_records_created_by_idx
on public.yacht_service_records (created_by) where created_by is not null;
create index yacht_service_records_changed_by_idx
on public.yacht_service_records (changed_by) where changed_by is not null;
create index yacht_items_created_by_idx
on public.yacht_items (created_by) where created_by is not null;
create index yacht_items_changed_by_idx
on public.yacht_items (changed_by) where changed_by is not null;
create index yacht_log_entries_created_by_idx
on public.yacht_log_entries (created_by) where created_by is not null;
create index yacht_log_entries_changed_by_idx
on public.yacht_log_entries (changed_by) where changed_by is not null;
create index yacht_expenses_created_by_idx
on public.yacht_expenses (created_by) where created_by is not null;
create index yacht_expenses_changed_by_idx
on public.yacht_expenses (changed_by) where changed_by is not null;
create index yacht_rest_days_changed_by_idx
on public.yacht_rest_days (changed_by) where changed_by is not null;

alter table public.yacht_equipment enable row level security;
alter table public.yacht_services enable row level security;
alter table public.yacht_service_records enable row level security;
alter table public.yacht_items enable row level security;
alter table public.yacht_item_changes enable row level security;
alter table public.yacht_log_entries enable row level security;
alter table public.yacht_expenses enable row level security;
alter table public.yacht_rest_days enable row level security;
alter table public.yacht_rest_months enable row level security;
revoke all on table
  public.yacht_equipment,
  public.yacht_services,
  public.yacht_service_records,
  public.yacht_items,
  public.yacht_item_changes,
  public.yacht_log_entries,
  public.yacht_expenses,
  public.yacht_rest_days,
  public.yacht_rest_months
from public, anon, authenticated;
-- The server reads; everything is changed through the functions below.
revoke insert, update, delete, truncate, references, trigger on table
  public.yacht_equipment,
  public.yacht_services,
  public.yacht_service_records,
  public.yacht_items,
  public.yacht_item_changes,
  public.yacht_log_entries,
  public.yacht_expenses,
  public.yacht_rest_days,
  public.yacht_rest_months
from service_role;
grant select on table
  public.yacht_equipment,
  public.yacht_services,
  public.yacht_service_records,
  public.yacht_items,
  public.yacht_item_changes,
  public.yacht_log_entries,
  public.yacht_expenses,
  public.yacht_rest_days,
  public.yacht_rest_months
to service_role;
create trigger yacht_equipment_words
before insert or update on public.yacht_equipment
for each row execute function private.bluedeck_refuse_objectionable_text(
  'name', 'maker', 'model', 'place', 'details'
);
create trigger yacht_services_words
before insert or update on public.yacht_services
for each row execute function private.bluedeck_refuse_objectionable_text(
  'title', 'details'
);
create trigger yacht_service_records_words
before insert or update on public.yacht_service_records
for each row execute function private.bluedeck_refuse_objectionable_text(
  'title', 'worker', 'details'
);
create trigger yacht_items_words
before insert or update on public.yacht_items
for each row execute function private.bluedeck_refuse_objectionable_text(
  'name', 'place', 'supplier', 'details'
);
create trigger yacht_log_entries_words
before insert or update on public.yacht_log_entries
for each row execute function private.bluedeck_refuse_objectionable_text(
  'from_place', 'to_place', 'details'
);
create trigger yacht_expenses_words
before insert or update on public.yacht_expenses
for each row execute function private.bluedeck_refuse_objectionable_text(
  'supplier', 'details'
);
create trigger yacht_rest_days_words
before insert or update on public.yacht_rest_days
for each row execute function private.bluedeck_refuse_objectionable_text(
  'note'
);

-- 5. Writing, changing and deleting ------------------------------------------

-- Where each kind of record is kept, what can be written into it, how many a
-- yacht has room for, and whether everybody on board may change it. What is
-- not shared belongs to its writer and to the captain.
create function private.bluedeck_record_rule(p_kind text)
returns table (place text, fields text[], most integer, shared boolean)
language sql
immutable
set search_path to ''
as $function$
  select rule.place, rule.fields, rule.most, rule.shared
  from (
    values
      (
        'equipment', 'public.yacht_equipment',
        array[
          'kind', 'name', 'maker', 'model', 'serial_number', 'place',
          'details', 'hours', 'hours_on'
        ],
        300, true
      ),
      (
        'service', 'public.yacht_services',
        array[
          'equipment_id', 'title', 'details', 'every_months', 'every_hours',
          'last_done_on', 'last_done_hours', 'assigned_to'
        ],
        1000, true
      ),
      (
        'service-record', 'public.yacht_service_records',
        array[
          'equipment_id', 'service_id', 'title', 'done_on', 'hours',
          'worker', 'details'
        ],
        20000, false
      ),
      (
        'item', 'public.yacht_items',
        array[
          'name', 'category', 'place', 'unit', 'quantity', 'minimum',
          'to_buy', 'part_number', 'supplier', 'expires_on', 'details',
          'equipment_id'
        ],
        5000, true
      ),
      (
        'log', 'public.yacht_log_entries',
        array[
          'kind', 'day', 'starts_at', 'ends_on', 'ends_at', 'from_place',
          'to_place', 'distance', 'people', 'wind', 'wind_from', 'sea',
          'fuel', 'water', 'drill', 'taking_part', 'engine_hours', 'details'
        ],
        20000, false
      ),
      (
        'expense', 'public.yacht_expenses',
        array[
          'day', 'amount', 'currency', 'category', 'supplier', 'paid_with',
          'details'
        ],
        20000, false
      )
  ) as rule (kind, place, fields, most, shared)
  where rule.kind = p_kind;
$function$;

-- Writes one record down, or changes what was sent of it and nothing else.
-- Tables and columns come from the rule above, never from outside.
create function public.bluedeck_save_yacht_record(p_user_id uuid, p_yacht_id uuid, p_kind text, p_id uuid, p_is_new boolean, p_change jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  board text := private.bluedeck_place_on_yacht(p_user_id, p_yacht_id);
  rule record;
  writer uuid;
  there integer;
  columns text;
  sources text;
begin
  select * into rule from private.bluedeck_record_rule(p_kind);
  if board is null or rule.place is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if p_change ->> 'assigned_to' is not null and not
    private.bluedeck_is_on_board(p_yacht_id, (p_change ->> 'assigned_to')::uuid)
  then
    return jsonb_build_object('ok', false, 'reason', 'person_left');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('bluedeck:record:' || p_yacht_id::text, 0)
  );
  execute format(
    'select record.created_by from %s as record '
    'where record.id = $1 and record.yacht_id = $2 for update',
    rule.place
  ) into writer using p_id, p_yacht_id;
  get diagnostics there = row_count;

  -- The stock changes by what is used and added; see bluedeck_change_stock.
  if p_kind = 'item' and not p_is_new then
    p_change := p_change - 'quantity';
  end if;
  select
    string_agg(quote_ident(field), ', '),
    string_agg('sent.' || quote_ident(field), ', ')
  into columns, sources
  from unnest(rule.fields) as field
  where p_change ? field;

  if p_is_new then
    if there > 0 then
      -- Sent once more after a lost answer it is the same record.
      return case
        when writer = p_user_id then jsonb_build_object('ok', true)
        else jsonb_build_object('ok', false, 'reason', 'not_found')
      end;
    end if;
    execute format(
      'select count(*) from %s as record where record.yacht_id = $1', rule.place
    ) into there using p_yacht_id;
    if there >= rule.most then
      return jsonb_build_object('ok', false, 'reason', 'limit');
    end if;
    execute format(
      'insert into %1$s (id, yacht_id, created_by, changed_by, %2$s) '
      'select $1, $2, $3, $3, %3$s '
      'from jsonb_populate_record(null::%1$s, $4) as sent',
      rule.place, columns, sources
    ) using p_id, p_yacht_id, p_user_id, p_change;
    return jsonb_build_object('ok', true);
  end if;

  if there = 0 then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if board <> 'captain' and not rule.shared
    and writer is distinct from p_user_id
  then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  if columns is not null then
    execute format(
      'update %1$s as record set (changed_by, changed_at, %2$s) = ('
      'select $1, statement_timestamp(), %3$s '
      'from jsonb_populate_record(null::%1$s, $2) as sent) '
      'where record.id = $3',
      rule.place, columns, sources
    ) using p_user_id, p_change, p_id;
  end if;
  return jsonb_build_object('ok', true);
exception
  -- The machine it belongs to is gone in the meantime.
  when foreign_key_violation then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
end;
$function$;

-- The captain, or whoever wrote it.
create function public.bluedeck_delete_yacht_record(p_user_id uuid, p_yacht_id uuid, p_kind text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  board text := private.bluedeck_place_on_yacht(p_user_id, p_yacht_id);
  rule record;
  writer uuid;
  there integer;
begin
  select * into rule from private.bluedeck_record_rule(p_kind);
  if board is null or rule.place is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  execute format(
    'select record.created_by from %s as record '
    'where record.id = $1 and record.yacht_id = $2 for update',
    rule.place
  ) into writer using p_id, p_yacht_id;
  get diagnostics there = row_count;
  if there = 0 then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if board <> 'captain' and writer is distinct from p_user_id then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  execute format('delete from %s as record where record.id = $1', rule.place)
  using p_id;
  return jsonb_build_object('ok', true);
end;
$function$;

-- What the hour meters show now: {"<equipment>": 1240.5}. Only what has a
-- meter is changed.
create function public.bluedeck_set_running_hours(p_user_id uuid, p_yacht_id uuid, p_hours jsonb, p_day date)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if private.bluedeck_place_on_yacht(p_user_id, p_yacht_id) is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  update public.yacht_equipment as machine
  set hours = shown.value::numeric,
      hours_on = p_day,
      changed_by = p_user_id,
      changed_at = statement_timestamp()
  from jsonb_each_text(p_hours) as shown
  where machine.yacht_id = p_yacht_id
    and machine.id = shown.key::uuid
    and machine.hours is not null;
  return jsonb_build_object('ok', true);
end;
$function$;

-- Takes from the stock, adds to it, or says what was counted.
create function public.bluedeck_change_stock(p_user_id uuid, p_yacht_id uuid, p_item_id uuid, p_id uuid, p_kind text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  item public.yacht_items;
begin
  if private.bluedeck_place_on_yacht(p_user_id, p_yacht_id) is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  select stored.*
  into item
  from public.yacht_items as stored
  where stored.id = p_item_id
    and stored.yacht_id = p_yacht_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  -- Sent once more after a lost answer it is counted once.
  if not exists (
    select 1
    from public.yacht_item_changes as change
    where change.id = p_id
      and change.item_id = item.id
  ) then
    update public.yacht_items as stored
    set quantity = case p_kind
          when 'used' then greatest(0, stored.quantity - p_amount)
          when 'added' then stored.quantity + p_amount
          else p_amount
        end,
        -- What was bought leaves the shopping list.
        to_buy = case p_kind
          when 'added' then greatest(0, stored.to_buy - p_amount)
          else stored.to_buy
        end,
        changed_by = p_user_id,
        changed_at = statement_timestamp()
    where stored.id = item.id
    returning stored.* into item;
    insert into public.yacht_item_changes (
      id, item_id, kind, amount, quantity, created_by
    )
    values (p_id, item.id, p_kind, p_amount, item.quantity, p_user_id);
  end if;
  return jsonb_build_object(
    'ok', true, 'quantity', item.quantity, 'toBuy', item.to_buy
  );
end;
$function$;

-- The hours of one person, for one day or several:
-- [{"day": "2027-01-01", "work": "0…1…", "note": ""}]. Everybody writes the
-- own hours; the captain can also correct those of others.
create function public.bluedeck_save_rest_days(p_user_id uuid, p_yacht_id uuid, p_crew_profile_id uuid, p_days jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  board text := private.bluedeck_place_on_yacht(p_user_id, p_yacht_id);
begin
  if board is null or not (
    private.bluedeck_is_on_board(p_yacht_id, p_crew_profile_id)
    -- What somebody wrote before leaving can still be put right.
    or board = 'captain' and exists (
      select 1
      from public.yacht_rest_days as kept
      where kept.yacht_id = p_yacht_id
        and kept.crew_profile_id = p_crew_profile_id
    )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if board <> 'captain' and not exists (
    select 1
    from public.crew_profiles as profile
    where profile.id = p_crew_profile_id
      and profile.user_id = p_user_id
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  with changed as (
    insert into public.yacht_rest_days as kept (
      yacht_id, crew_profile_id, day, work, note, changed_by
    )
    select
      p_yacht_id, p_crew_profile_id, sent.day, sent.work,
      btrim(coalesce(sent.note, '')), p_user_id
    from jsonb_to_recordset(p_days) as sent (day date, work text, note text)
    on conflict (yacht_id, crew_profile_id, day) do update
    set work = excluded.work,
        note = excluded.note,
        changed_by = excluded.changed_by,
        changed_at = statement_timestamp()
    where (kept.work, kept.note) is distinct from (excluded.work, excluded.note)
    returning kept.day
  )
  delete from public.yacht_rest_months as agreed
  using changed
  where agreed.yacht_id = p_yacht_id
    and agreed.crew_profile_id = p_crew_profile_id
    and agreed.month = date_trunc('month', changed.day)::date;
  return jsonb_build_object('ok', true);
end;
$function$;

-- Whoever worked says that a month is right, and the captain that it was seen.
create function public.bluedeck_agree_to_rest_month(p_user_id uuid, p_yacht_id uuid, p_crew_profile_id uuid, p_month date)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  board text := private.bluedeck_place_on_yacht(p_user_id, p_yacht_id);
  is_own boolean := exists (
    select 1
    from public.crew_profiles as profile
    where profile.id = p_crew_profile_id
      and profile.user_id = p_user_id
  );
begin
  if board is null or not exists (
    select 1
    from public.yacht_rest_days as kept
    where kept.yacht_id = p_yacht_id
      and kept.crew_profile_id = p_crew_profile_id
      and date_trunc('month', kept.day)::date = p_month
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if board <> 'captain' and not is_own then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  insert into public.yacht_rest_months as agreed (
    yacht_id, crew_profile_id, month, confirmed_at, approved_at, approved_by
  )
  values (
    p_yacht_id, p_crew_profile_id, p_month,
    case when is_own then statement_timestamp() end,
    case when board = 'captain' then statement_timestamp() end,
    case when board = 'captain' then p_user_id end
  )
  on conflict (yacht_id, crew_profile_id, month) do update
  set confirmed_at = coalesce(agreed.confirmed_at, excluded.confirmed_at),
      approved_at = coalesce(agreed.approved_at, excluded.approved_at),
      approved_by = coalesce(agreed.approved_by, excluded.approved_by);
  return jsonb_build_object('ok', true);
end;
$function$;

-- Photos of every kind of record ---------------------------------------------

alter table public.yacht_record_photos
  alter column work_order_id drop not null,
  add column equipment_id uuid
    references public.yacht_equipment (id) on delete cascade,
  add column service_record_id uuid
    references public.yacht_service_records (id) on delete cascade,
  add column item_id uuid
    references public.yacht_items (id) on delete cascade,
  add column log_entry_id uuid
    references public.yacht_log_entries (id) on delete cascade,
  add column expense_id uuid
    references public.yacht_expenses (id) on delete cascade,
  add constraint yacht_record_photos_belongs_to_one_record check (
    num_nonnulls(
      work_order_id, equipment_id, service_record_id, item_id, log_entry_id,
      expense_id
    ) = 1
  );
create index yacht_record_photos_equipment_id_idx
on public.yacht_record_photos (equipment_id, created_at)
where equipment_id is not null;
create index yacht_record_photos_service_record_id_idx
on public.yacht_record_photos (service_record_id, created_at)
where service_record_id is not null;
create index yacht_record_photos_item_id_idx
on public.yacht_record_photos (item_id, created_at) where item_id is not null;
create index yacht_record_photos_log_entry_id_idx
on public.yacht_record_photos (log_entry_id, created_at)
where log_entry_id is not null;
create index yacht_record_photos_expense_id_idx
on public.yacht_record_photos (expense_id, created_at)
where expense_id is not null;

-- Adds a stored photo to a record: everybody on board, but to an expense only
-- its writer and the captain.
create function public.bluedeck_attach_photo(p_user_id uuid, p_yacht_id uuid, p_id uuid, p_kind text, p_record_id uuid, p_stage text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  board text := private.bluedeck_place_on_yacht(p_user_id, p_yacht_id);
  source text := case
    when p_kind = 'work' then 'public.yacht_work_orders'
    else (select rule.place from private.bluedeck_record_rule(p_kind) as rule)
  end;
  link text := case p_kind
    when 'work' then 'work_order_id'
    when 'equipment' then 'equipment_id'
    when 'service-record' then 'service_record_id'
    when 'item' then 'item_id'
    when 'log' then 'log_entry_id'
    when 'expense' then 'expense_id'
  end;
  stored_path text := p_yacht_id::text || '/' || p_id::text || '.webp';
  writer uuid;
  there integer;
begin
  if board is null or source is null or link is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  execute format(
    'select record.created_by from %s as record '
    'where record.id = $1 and record.yacht_id = $2 for update',
    source
  ) into writer using p_record_id, p_yacht_id;
  get diagnostics there = row_count;
  if there = 0 then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if p_kind = 'expense' and board <> 'captain'
    and writer is distinct from p_user_id
  then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  -- Sent once more after a lost answer it is the same photo.
  execute format(
    'select count(*) from public.yacht_record_photos as photo '
    'where photo.id = $1 and photo.%I = $2', link
  ) into there using p_id, p_record_id;
  if there > 0 then
    return jsonb_build_object('ok', true);
  end if;
  execute format(
    'select count(*) from public.yacht_record_photos as photo '
    'where photo.%I = $1', link
  ) into there using p_record_id;
  if there >= 12 then
    return jsonb_build_object('ok', false, 'reason', 'limit');
  end if;
  if not exists (
    select 1
    from storage.objects as stored
    where stored.bucket_id = 'yacht-records'
      and stored.name = stored_path
  ) then
    return jsonb_build_object('ok', false, 'reason', 'file_missing');
  end if;
  execute format(
    'insert into public.yacht_record_photos '
    '(id, yacht_id, stage, path, added_by, %I) '
    'values ($1, $2, $3, $4, $5, $6)', link
  ) using p_id, p_yacht_id, p_stage, stored_path, p_user_id, p_record_id;
  return jsonb_build_object('ok', true);
end;
$function$;

-- The pages of before this release still add photos in the old way.
create or replace function public.bluedeck_add_record_photo(p_user_id uuid, p_id uuid, p_work_order_id uuid, p_stage text)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  select coalesce(
    (
      select public.bluedeck_attach_photo(
        p_user_id, work.yacht_id, p_id, 'work', work.id, p_stage
      )
      from public.yacht_work_orders as work
      where work.id = p_work_order_id
    ),
    jsonb_build_object('ok', false, 'reason', 'not_found')
  );
$function$;

-- 6. Who is told what --------------------------------------------------------

alter table private.bluedeck_notifications
  drop constraint bluedeck_notifications_kind_check,
  add constraint bluedeck_notifications_kind_check check (
    kind in (
      'crew_invited', 'invitation_answered', 'crew_left', 'crew_removed',
      'checklist_assigned', 'checklist_returned', 'checklist_done',
      'checklists_due', 'work_reported', 'work_urgent', 'work_assigned',
      'work_noted', 'work_done', 'work_due', 'maintenance_due',
      'stock_expiring', 'document_expiring', 'report_received',
      'support_message'
    )
  );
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

  -- Services that have come close or are late, in one message for each yacht
  -- and person: the captain, and whoever the service is given to.
  for item in
    with standing as (
      select
        service.id,
        service.yacht_id,
        service.title,
        machine.name as equipment,
        yacht.name as yacht_name,
        yacht.owner_id,
        profile.user_id as assigned_user,
        service.told_for,
        private.bluedeck_service_state(
          service.next_due_on, service.next_due_hours, machine.hours,
          service.every_hours, p_today
        ) as state,
        service.next_due_on,
        service.next_due_hours
      from public.yacht_services as service
      inner join public.yacht_equipment as machine
        on machine.id = service.equipment_id
      inner join public.yachts as yacht on yacht.id = service.yacht_id
      left join public.crew_profiles as profile
        on profile.id = service.assigned_to
    ),
    fresh as (
      update public.yacht_services as service
      set told_for = concat_ws(
        '/', standing.state, standing.next_due_on, standing.next_due_hours
      )
      from standing
      where standing.id = service.id
        and standing.state in ('soon', 'late')
        and standing.told_for is distinct from concat_ws(
          '/', standing.state, standing.next_due_on, standing.next_due_hours
        )
      returning standing.*
    )
    select
      reader.user_id,
      fresh.yacht_id,
      min(fresh.yacht_name) as yacht_name,
      count(*) as amount,
      count(*) filter (where fresh.state = 'late') as late,
      (array_agg(fresh.title order by fresh.state, fresh.title))[1] as title,
      (array_agg(fresh.equipment order by fresh.state, fresh.title))[1]
        as equipment
    from fresh
    cross join lateral (
      select fresh.owner_id as user_id
      union
      select fresh.assigned_user where fresh.assigned_user is not null
    ) as reader
    group by reader.user_id, fresh.yacht_id
  loop
    perform private.bluedeck_notify(
      item.user_id,
      'maintenance_due',
      item.yacht_id::text,
      format('/yachts/%s/maintenance', item.yacht_id),
      jsonb_build_object(
        'title', item.title,
        'equipment', item.equipment,
        'count', item.amount,
        'late', item.late,
        'yacht', item.yacht_name
      ),
      null,
      item.yacht_id
    );
    noted := noted + 1;
  end loop;

  -- Flares, medicine and whatever else has a last day: a month before, and
  -- once more on the day itself.
  for item in
    with standing as (
      select
        stored.id,
        stored.yacht_id,
        stored.name,
        stored.expires_on,
        yacht.owner_id,
        yacht.name as yacht_name,
        case when stored.expires_on <= p_today then 'expired' else 'soon' end
          || '/' || stored.expires_on as mark
      from public.yacht_items as stored
      inner join public.yachts as yacht on yacht.id = stored.yacht_id
      where stored.quantity > 0
        and stored.expires_on <= p_today + 30
    ),
    fresh as (
      update public.yacht_items as stored
      set told_for = standing.mark
      from standing
      where standing.id = stored.id
        and stored.told_for is distinct from standing.mark
      returning standing.*
    )
    select
      fresh.owner_id as user_id,
      fresh.yacht_id,
      min(fresh.yacht_name) as yacht_name,
      count(*) as amount,
      (array_agg(fresh.name order by fresh.expires_on, fresh.name))[1] as name,
      min(fresh.expires_on) as day
    from fresh
    group by fresh.owner_id, fresh.yacht_id
  loop
    perform private.bluedeck_notify(
      item.user_id,
      'stock_expiring',
      item.yacht_id::text,
      format('/yachts/%s/inventory', item.yacht_id),
      jsonb_build_object(
        'item', item.name,
        'count', item.amount,
        'day', item.day,
        'yacht', item.yacht_name
      ),
      null,
      item.yacht_id
    );
    noted := noted + 1;
  end loop;

  return noted;
end;
$function$;

-- How long it stays, leaving, and the copy of the own data -------------------

-- Hours of rest go three years after the day, what was taken from the stock
-- after two.
create or replace function private.bluedeck_purge_yacht_and_account_records(p_checklist_limit integer default 200, p_orphan_limit integer default 500, p_invitation_limit integer default 500)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private', 'storage'
as $function$
declare
  checklist_limit integer := least(greatest(coalesce(p_checklist_limit, 200), 1), 500);
  orphan_limit integer := least(greatest(coalesce(p_orphan_limit, 500), 1), 1000);
  invitation_limit integer := least(greatest(coalesce(p_invitation_limit, 500), 1), 1000);
  target record;
  purged_checklists integer := 0;
  queued_objects integer := 0;
  purged_invitations integer := 0;
  affected integer;
begin
  delete from public.yacht_rest_days
  where day < current_date - interval '3 years';
  delete from public.yacht_rest_months
  where month < current_date - interval '37 months';
  delete from public.yacht_item_changes
  where created_at < statement_timestamp() - interval '2 years';

  for target in
    select checklist.id
    from public.yacht_checklists as checklist
    where lower(btrim(coalesce(checklist.status, ''))) = 'completed'
      and checklist.completed_at is not null
      and checklist.completed_at < statement_timestamp() - interval '6 months'
      -- The first checklist of a series is the pattern for the next ones.
      and checklist.recurrence_enabled is not true
    order by checklist.completed_at, checklist.id
    for update skip locked
    limit checklist_limit
  loop
    insert into private.bluedeck_storage_deletion_queue (
      storage_object_id,
      bucket_id,
      object_name,
      reason,
      source_id
    )
    select
      photo.object_id,
      'task-photos',
      photo.object_name,
      'checklist_retention',
      target.id
    from private.bluedeck_checklist_photos(target.id) as photo
    on conflict (storage_object_id) do nothing;

    get diagnostics affected = row_count;
    queued_objects := queued_objects + affected;

    -- Preserve the immutable task identifier and its yacht while the parent is
    -- still visible. A cascade delete may otherwise make the child trigger's
    -- parent lookup return NULL.
    insert into private.bluedeck_checklist_item_tombstones (
      item_id,
      yacht_id,
      deleted_by,
      source
    )
    select
      item.id,
      checklist.yacht_id,
      null,
      'item-delete'
    from public.yacht_checklist_items as item
    inner join public.yacht_checklists as checklist
      on checklist.id = item.checklist_id
    where checklist.id = target.id
    on conflict (item_id) do nothing;

    delete from public.yacht_checklists as checklist
    where checklist.id = target.id;

    get diagnostics affected = row_count;
    purged_checklists := purged_checklists + affected;
  end loop;

  -- A running series keeps its first checklist, but not what the crew added
  -- to it: names and proof photos go after the same six months.
  for target in
    select checklist.id, checklist.recurrence_template
    from public.yacht_checklists as checklist
    where lower(btrim(coalesce(checklist.status, ''))) = 'completed'
      and checklist.completed_at < statement_timestamp() - interval '6 months'
      and checklist.recurrence_enabled is true
      and exists (
        select 1
        from public.yacht_checklist_items as item
        where item.checklist_id = checklist.id
          and (
            item.completed_by is not null
            or position('after' in coalesce(item.note, '')) > 0
          )
      )
    order by checklist.completed_at, checklist.id
    for update skip locked
    limit checklist_limit
  loop
    insert into private.bluedeck_storage_deletion_queue (
      storage_object_id,
      bucket_id,
      object_name,
      reason,
      source_id
    )
    select
      photo.object_id,
      'task-photos',
      photo.object_name,
      'checklist_retention',
      target.id
    from private.bluedeck_checklist_photos(target.id) as photo
    where not exists (
      select 1
      from jsonb_array_elements(target.recurrence_template) as pattern(value)
      where private.bluedeck_task_photo_reference_path(
        pattern.value ->> 'before_photo_url'
      ) = photo.object_name
    )
    on conflict (storage_object_id) do nothing;

    get diagnostics affected = row_count;
    queued_objects := queued_objects + affected;

    update public.yacht_checklist_items as item
    set completed_by = null,
        note = (
          select jsonb_build_object(
            'before_photo_url',
            pattern.value ->> 'before_photo_url'
          )::text
          from jsonb_array_elements(target.recurrence_template)
            as pattern(value)
          where pattern.value ->> 'source_item_id' = item.id::text
            and pattern.value ? 'before_photo_url'
          limit 1
        )
    where item.checklist_id = target.id;
  end loop;

  insert into private.bluedeck_storage_deletion_queue (
    storage_object_id,
    bucket_id,
    object_name,
    reason,
    source_id
  )
  select
    object.id,
    object.bucket_id,
    object.name,
    'legacy_task_orphan',
    tombstone.item_id
  from storage.objects as object
  inner join private.bluedeck_checklist_item_tombstones as tombstone
    on tombstone.item_id = private.bluedeck_storage_path_task_id(object.name)
  where object.bucket_id = 'task-photos'
    and object.created_at < statement_timestamp() - interval '30 days'
    and not exists (
      select 1
      from private.bluedeck_storage_deletion_queue as queued
      where queued.storage_object_id = object.id
    )
    and not exists (
      select 1
      from private.bluedeck_task_photo_bindings as binding
      where binding.object_name = object.name
    )
  order by object.created_at, object.id
  limit orphan_limit
  on conflict (storage_object_id) do nothing;

  get diagnostics affected = row_count;
  queued_objects := queued_objects + affected;

  queued_objects := queued_objects
    + private.bluedeck_queue_unused_files(orphan_limit);

  with expired as (
    select invitation.id
    from public.crew_invitations as invitation
    where (
      lower(btrim(invitation.status)) = 'pending'
      and invitation.expires_at
        < statement_timestamp() - interval '30 days'
    ) or (
      lower(btrim(invitation.status)) <> 'pending'
      and greatest(
        invitation.created_at,
        invitation.expires_at,
        coalesce(invitation.accepted_at, '-infinity'::timestamptz),
        coalesce(invitation.revoked_at, '-infinity'::timestamptz),
        coalesce(invitation.declined_at, '-infinity'::timestamptz)
      )
        < statement_timestamp() - interval '1 year'
    )
    order by invitation.created_at, invitation.id
    for update skip locked
    limit invitation_limit
  )
  delete from public.crew_invitations as invitation
  using expired
  where invitation.id = expired.id;

  get diagnostics purged_invitations = row_count;

  -- Places that were reserved for people who never answered.
  perform private.bluedeck_release_invited_membership(
    membership.yacht_id,
    membership.crew_profile_id
  )
  from public.yacht_crew_memberships as membership
  where lower(btrim(coalesce(membership.status, ''))) in ('invited', 'pending')
    and membership.created_at < statement_timestamp() - interval '30 days'
    and not exists (
      select 1
      from public.crew_invitations as invitation
      where invitation.yacht_id = membership.yacht_id
        and invitation.crew_profile_id = membership.crew_profile_id
        and invitation.status in ('pending', 'expired')
    );

  -- Profiles that stood in for an invited person without an account.
  delete from public.crew_profiles as profile
  using private.crew_invitation_placeholders as placeholder
  where profile.id = placeholder.crew_profile_id
    and profile.user_id is null
    and not exists (
      select 1
      from public.crew_invitations as invitation
      where invitation.crew_profile_id = profile.id
        and invitation.status in ('pending', 'expired')
    )
    and not exists (
      select 1
      from public.yacht_crew_memberships as membership
      where membership.crew_profile_id = profile.id
        and lower(btrim(coalesce(membership.status, ''))) = 'active'
    );

  delete from public.contact_messages as message
  where message.created_at < statement_timestamp() - interval '2 years';

  -- Notes about records that lost their account or their place long ago.
  delete from private.bluedeck_identity_drift_quarantine as note
  where note.quarantined_at < statement_timestamp() - interval '1 year';
  delete from private.membership_authority_quarantine as note
  where note.quarantined_at < statement_timestamp() - interval '1 year';

  -- Backups end earlier than this, so no deleted account can come back.
  delete from private.bluedeck_deleted_accounts as gone
  where gone.deleted_at < statement_timestamp() - interval '90 days';
  delete from private.bluedeck_password_checks as checks
  where checks.first_wrong_at < statement_timestamp() - interval '1 day';
  delete from private.bluedeck_files_kept_for_review as kept
  where not exists (
    select 1
    from storage.objects as object
    where object.id = kept.storage_object_id
  );

  delete from private.bluedeck_checklist_item_tombstones as tombstone
  where tombstone.deleted_at < statement_timestamp() - interval '2 years'
    and not exists (
      select 1
      from storage.objects as object
      where object.bucket_id = 'task-photos'
        and private.bluedeck_storage_path_task_id(object.name) = tombstone.item_id
    );

  return jsonb_build_object(
    'purgedChecklists', purged_checklists,
    'queuedObjects', queued_objects,
    'purgedInvitations', purged_invitations
  );
end;
$function$;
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
    update public.yacht_services as service
    set assigned_to = null
    where service.yacht_id = old.yacht_id
      and service.assigned_to = old.crew_profile_id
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
    'yachtPhotos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', yacht.name,
        'addedAt', photo.created_at,
        'file', jsonb_build_object(
          'bucket', 'yacht-records', 'path', photo.path
        )
      ) order by photo.created_at desc), '[]'::jsonb)
      from public.yacht_record_photos as photo
      inner join public.yachts as yacht on yacht.id = photo.yacht_id
      where photo.added_by = p_user_id
    ),
    'maintenance', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', done.title,
        'equipment', machine.name,
        'yacht', yacht.name,
        'description', nullif(done.details, ''),
        'at', done.done_on
      ) order by done.done_on desc), '[]'::jsonb)
      from public.yacht_service_records as done
      inner join public.yacht_equipment as machine
        on machine.id = done.equipment_id
      inner join public.yachts as yacht on yacht.id = done.yacht_id
      where done.created_by = p_user_id
    ),
    'logEntries', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'type', entry.kind,
        'yacht', yacht.name,
        'at', entry.day,
        'fromPlace', nullif(entry.from_place, ''),
        'toPlace', nullif(entry.to_place, ''),
        'description', case
          when entry.created_by = p_user_id then nullif(entry.details, '')
        end
      ) order by entry.day desc), '[]'::jsonb)
      from public.yacht_log_entries as entry
      inner join public.yachts as yacht on yacht.id = entry.yacht_id
      where entry.created_by = p_user_id
        or mine.id = any (entry.taking_part)
    ),
    'expenses', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', nullif(expense.supplier, ''),
        'amount', expense.amount::text || ' ' || expense.currency,
        'category', expense.category,
        'yacht', yacht.name,
        'at', expense.day,
        'description', nullif(expense.details, '')
      ) order by expense.day desc), '[]'::jsonb)
      from public.yacht_expenses as expense
      inner join public.yachts as yacht on yacht.id = expense.yacht_id
      where expense.created_by = p_user_id
    ),
    'stockChanges', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', item.name,
        'status', change.kind,
        'amount', change.amount::text,
        'yacht', yacht.name,
        'at', change.created_at
      ) order by change.created_at desc), '[]'::jsonb)
      from public.yacht_item_changes as change
      inner join public.yacht_items as item on item.id = change.item_id
      inner join public.yachts as yacht on yacht.id = item.yacht_id
      where change.created_by = p_user_id
    ),
    'hoursOfRest', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'yacht', yacht.name,
        'at', kept.day,
        'work', kept.work,
        'notes', nullif(kept.note, '')
      ) order by kept.day desc), '[]'::jsonb)
      from public.yacht_rest_days as kept
      inner join public.yachts as yacht on yacht.id = kept.yacht_id
      where kept.crew_profile_id = mine.id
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

-- 7. Rights ------------------------------------------------------------------

revoke all on function
  private.bluedeck_record_rule(text),
  private.bluedeck_service_state(date, numeric, numeric, integer, date),
  private.bluedeck_take_back_hours(uuid, date, numeric, numeric),
  private.bluedeck_follow_service_record(),
  private.bluedeck_follow_log_entry()
from public;

revoke all on function
  public.bluedeck_save_yacht_record(uuid, uuid, text, uuid, boolean, jsonb),
  public.bluedeck_delete_yacht_record(uuid, uuid, text, uuid),
  public.bluedeck_set_running_hours(uuid, uuid, jsonb, date),
  public.bluedeck_change_stock(uuid, uuid, uuid, uuid, text, numeric),
  public.bluedeck_save_rest_days(uuid, uuid, uuid, jsonb),
  public.bluedeck_agree_to_rest_month(uuid, uuid, uuid, date),
  public.bluedeck_attach_photo(uuid, uuid, uuid, text, uuid, text)
from public, anon, authenticated;
grant execute on function
  public.bluedeck_save_yacht_record(uuid, uuid, text, uuid, boolean, jsonb),
  public.bluedeck_delete_yacht_record(uuid, uuid, text, uuid),
  public.bluedeck_set_running_hours(uuid, uuid, jsonb, date),
  public.bluedeck_change_stock(uuid, uuid, uuid, uuid, text, numeric),
  public.bluedeck_save_rest_days(uuid, uuid, uuid, jsonb),
  public.bluedeck_agree_to_rest_month(uuid, uuid, uuid, date),
  public.bluedeck_attach_photo(uuid, uuid, uuid, text, uuid, text)
to service_role;

commit;
