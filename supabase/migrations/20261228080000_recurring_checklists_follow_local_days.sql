-- Recurring checklists: start each period at the yacht's own midnight, never
-- repeat the first day, and never let one yacht stop everybody's renewal.

begin;

alter table public.yacht_checklists
  add column if not exists recurrence_time_zone text;

comment on column public.yacht_checklists.recurrence_time_zone is
  'Time zone of the device that created a recurring checklist, for example Europe/Istanbul. Its periods start at midnight there; null means UTC.';

create or replace function private.bluedeck_clean_recurrence_time_zone()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog'
as $function$
begin
  if new.recurrence_time_zone is null then
    return new;
  end if;

  if new.recurrence_time_zone !~ '^[A-Za-z_]{1,30}(/[A-Za-z0-9_+-]{1,30}){0,2}$' then
    new.recurrence_time_zone := null;
    return new;
  end if;

  -- A device may know a zone this server does not. UTC is then used instead
  -- of refusing the whole checklist.
  begin
    perform statement_timestamp() at time zone new.recurrence_time_zone;
  exception
    when invalid_parameter_value then
      new.recurrence_time_zone := null;
  end;

  return new;
end;
$function$;

revoke all on function private.bluedeck_clean_recurrence_time_zone()
  from public, anon, authenticated, service_role;

drop trigger if exists bluedeck_clean_recurrence_time_zone
  on public.yacht_checklists;
create trigger bluedeck_clean_recurrence_time_zone
  before insert or update of recurrence_time_zone
  on public.yacht_checklists
  for each row
  execute function private.bluedeck_clean_recurrence_time_zone();

create or replace function private.bluedeck_recurrence_period_key(
  p_frequency text,
  p_day date
)
returns text
language sql
stable
set search_path to 'pg_catalog'
as $function$
  select case p_frequency
    when 'daily' then to_char(p_day, 'YYYY-MM-DD')
    when 'weekly' then to_char(p_day, 'IYYY-"W"IW')
    when 'monthly' then to_char(p_day, 'YYYY-MM')
  end;
$function$;

revoke all on function private.bluedeck_recurrence_period_key(text, date)
  from public, anon, authenticated, service_role;

create or replace function private.bluedeck_renew_recurring_checklists(
  p_now timestamp with time zone default statement_timestamp()
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
set "TimeZone" to 'UTC'
as $function$
declare
  -- A crew that is away does not collect an endless pile of missed lists.
  maximum_open_per_series constant integer := 31;
  source_record record;
  renewal_result jsonb;
  source_zone text;
  source_day date;
  current_day date;
  period_key text;
  open_in_series integer;
  created_count integer := 0;
  skipped_count integer := 0;
  disabled_count integer := 0;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('bluedeck:recurring-checklists', 0)
  );

  if exists (
    select 1
    from public.yacht_checklists as checklist
    where checklist.recurrence_enabled is true
      and (
        private.bluedeck_recurring_parent(
          checklist.recurring_from,
          checklist.items
        ) is not null
        or checklist.recurrence_period is not null
        or private.bluedeck_recurring_frequency(checklist.items) is null
        or not private.bluedeck_valid_recurrence_template_for_yacht(
          checklist.recurrence_template,
          checklist.yacht_id
        )
        or checklist.recurrence_key is distinct from
          private.bluedeck_recurring_key(checklist.id)
      )
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'Invalid enabled recurring checklist source metadata.';
  end if;

  update public.yacht_checklists as checklist
  set recurrence_enabled = false
  where checklist.recurrence_enabled is true
    and not private.bluedeck_has_active_checklist_assignee(
      checklist.yacht_id,
      checklist.assigned_to
    );
  get diagnostics disabled_count = row_count;

  for source_record in
    select
      checklist.id,
      checklist.created_at,
      checklist.due_date,
      checklist.recurrence_time_zone,
      private.bluedeck_recurring_frequency(checklist.items) as frequency
    from public.yacht_checklists as checklist
    where checklist.recurrence_enabled is true
      and private.bluedeck_recurring_parent(
        checklist.recurring_from,
        checklist.items
      ) is null
      and private.bluedeck_recurring_frequency(checklist.items) is not null
      and private.bluedeck_valid_recurrence_template_for_yacht(
        checklist.recurrence_template,
        checklist.yacht_id
      )
      and private.bluedeck_has_active_checklist_assignee(
        checklist.yacht_id,
        checklist.assigned_to
      )
    order by checklist.id
  loop
    source_zone := coalesce(source_record.recurrence_time_zone, 'UTC');
    current_day := (p_now at time zone source_zone)::date;
    source_day := (source_record.created_at at time zone source_zone)::date;
    period_key := private.bluedeck_recurrence_period_key(
      source_record.frequency,
      current_day
    );

    -- The first checklist of a series is itself the one for its own period.
    if period_key = private.bluedeck_recurrence_period_key(
        source_record.frequency,
        source_day
      )
      or period_key = private.bluedeck_recurrence_period_key(
        source_record.frequency,
        source_record.due_date
      )
    then
      skipped_count := skipped_count + 1;
      continue;
    end if;

    select count(*)::integer
    into open_in_series
    from public.yacht_checklists as checklist
    where checklist.recurring_from = source_record.id
      and lower(btrim(coalesce(checklist.status, ''))) = 'open';

    if open_in_series >= maximum_open_per_series then
      skipped_count := skipped_count + 1;
      continue;
    end if;

    begin
      renewal_result := public.bluedeck_create_recurring_checklist(
        source_record.id,
        period_key,
        current_day
      );
    exception
      when program_limit_exceeded then
        -- This yacht holds as many checklists as BlueDeck keeps. The other
        -- yachts still receive theirs.
        skipped_count := skipped_count + 1;
        continue;
    end;

    if coalesce((renewal_result ->> 'ok')::boolean, false)
      is distinct from true
    then
      raise exception using
        errcode = 'P0001',
        message = format(
          'Recurring checklist %s failed: %s',
          source_record.id,
          coalesce(renewal_result ->> 'reason', 'unknown_error')
        );
    end if;

    if coalesce((renewal_result ->> 'created')::boolean, false) then
      created_count := created_count + 1;
    else
      skipped_count := skipped_count + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'created', created_count,
    'skipped', skipped_count,
    'disabled', disabled_count,
    'renewed_at', p_now
  );
end;
$function$;

commit;
