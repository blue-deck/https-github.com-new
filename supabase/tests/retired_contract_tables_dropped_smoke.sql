begin;

do $test$
begin
  if to_regclass('public.yacht_contracts') is not null
    or to_regclass('public.crew_contracts') is not null
  then
    raise exception 'Retired contract tables must not exist';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_proc as proc
    inner join pg_catalog.pg_namespace as namespace on namespace.oid = proc.pronamespace
    where namespace.nspname in ('public', 'private')
      and proc.proname ilike '%contract%'
  ) then
    raise exception 'Retired contract functions must not exist';
  end if;

  if exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'yacht_memberships_contract_identity_key'
  ) then
    raise exception 'Contract-only membership key must not exist';
  end if;
end;
$test$;

rollback;
