-- Transactional check of the status of a crew profile: every profile has one,
-- and a new one is active. Isolated rows are rolled back at the end.

begin;

set local timezone = 'UTC';

do $test$
declare
  crew_user_id uuid := gen_random_uuid();
  crew_profile_id uuid := gen_random_uuid();
  status_default text;
  status_not_null boolean;
  inserted_status text;
  status_index_columns text[];
  status_index_predicate text;
  status_index_valid boolean;
  status_index_unique boolean;
  null_status_rejected boolean := false;
begin
  select
    pg_catalog.pg_get_expr(default_row.adbin, default_row.adrelid),
    column_row.attnotnull
  into status_default, status_not_null
  from pg_catalog.pg_attribute as column_row
  left join pg_catalog.pg_attrdef as default_row
    on default_row.adrelid = column_row.attrelid
    and default_row.adnum = column_row.attnum
  where column_row.attrelid = 'public.crew_profiles'::regclass
    and column_row.attname = 'status'
    and not column_row.attisdropped;

  if not found then
    raise exception 'crew_profiles.status is missing.';
  end if;

  if not status_not_null
    or status_default is null
    or pg_catalog.regexp_replace(status_default, '[[:space:]]+', '', 'g')
      not in ('''active''::text', '''active''')
  then
    raise exception
      'crew_profiles.status is not NOT NULL with the active default: default=%, not_null=%',
      status_default,
      status_not_null;
  end if;

  -- The migration must have normalized every legacy NULL/blank lifecycle row.
  if exists (
    select 1
    from public.crew_profiles as profile
    where profile.status is null
      or btrim(profile.status) = ''
  ) then
    raise exception 'The crew-profile status backfill left a NULL/blank row.';
  end if;

  select
    index_row.indisvalid and index_row.indisready,
    index_row.indisunique,
    pg_catalog.pg_get_expr(index_row.indpred, index_row.indrelid),
    array(
      select attribute.attname
      from unnest(index_row.indkey) with ordinality
        as key_column(attnum, ordinality)
      inner join pg_catalog.pg_attribute as attribute
        on attribute.attrelid = index_row.indrelid
        and attribute.attnum = key_column.attnum
      where key_column.attnum > 0
      order by key_column.ordinality
    )
  into
    status_index_valid,
    status_index_unique,
    status_index_predicate,
    status_index_columns
  from pg_catalog.pg_index as index_row
  where index_row.indexrelid =
    to_regclass('public.crew_profiles_active_directory_idx');

  if not found
    or not status_index_valid
    or status_index_unique
    or status_index_columns is distinct from array['public_crew_id', 'user_id']::text[]
    or status_index_predicate is null
    or pg_catalog.regexp_replace(
      lower(status_index_predicate),
      '[[:space:]()]',
      '',
      'g'
    ) <> 'status=''active''::text'
  then
    raise exception
      'The active crew-directory index is missing or malformed: columns=%, predicate=%',
      status_index_columns,
      status_index_predicate;
  end if;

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
  values (
    crew_user_id,
    'authenticated',
    'authenticated',
    'crew-status-smoke-' || crew_user_id || '@example.invalid',
    '',
    statement_timestamp(),
    '{}'::jsonb,
    jsonb_build_object('role', 'crew', 'full_name', 'Status Smoke Crew'),
    statement_timestamp(),
    statement_timestamp()
  );

  insert into public.profiles (id, email, full_name, role)
  values (
    crew_user_id,
    'crew-status-smoke-' || crew_user_id || '@example.invalid',
    'Status Smoke Crew',
    'crew'
  );

  -- Omitting status exercises the installed default instead of restating it.
  insert into public.crew_profiles (
    id,
    user_id,
    public_crew_id,
    full_name,
    email,
    current_position
  )
  values (
    crew_profile_id,
    crew_user_id,
    'STATUS-SMOKE-' || upper(left(crew_profile_id::text, 8)),
    'Status Smoke Crew',
    'crew-status-smoke-' || crew_user_id || '@example.invalid',
    'Deckhand'
  )
  returning status into inserted_status;

  if inserted_status <> 'active' then
    raise exception
      'A status-omitting crew profile did not default to active: %',
      inserted_status;
  end if;

  begin
    update public.crew_profiles
    set status = null
    where id = crew_profile_id;
  exception
    when not_null_violation then
      null_status_rejected := true;
  end;

  if not null_status_rejected then
    raise exception 'crew_profiles.status accepted NULL after migration.';
  end if;
end;
$test$;

rollback;
