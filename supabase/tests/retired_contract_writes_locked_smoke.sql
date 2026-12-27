begin;

do $test$
declare
  privilege text;
begin
  -- Users can no longer create or change contracts.
  foreach privilege in array array['insert', 'update'] loop
    if has_table_privilege('authenticated', 'public.yacht_contracts', privilege)
      or has_table_privilege('anon', 'public.yacht_contracts', privilege)
    then
      raise exception 'User % privilege remains on yacht_contracts', privilege;
    end if;
    if to_regclass('public.crew_contracts') is not null
      and (
        has_table_privilege('authenticated', 'public.crew_contracts', privilege)
        or has_table_privilege('anon', 'public.crew_contracts', privilege)
      )
    then
      raise exception 'User % privilege remains on crew_contracts', privilege;
    end if;
  end loop;

  -- Existing read and clean-up behaviour is unchanged.
  if not has_table_privilege('authenticated', 'public.yacht_contracts', 'select')
    or not has_table_privilege('authenticated', 'public.yacht_contracts', 'delete')
  then
    raise exception 'Authenticated select/delete on yacht_contracts must be preserved';
  end if;

  foreach privilege in array array['select', 'insert', 'update', 'delete'] loop
    if not has_table_privilege('service_role', 'public.yacht_contracts', privilege) then
      raise exception 'Service maintenance privilege % missing on yacht_contracts', privilege;
    end if;
  end loop;

  -- Audit protections are still in place.
  if not exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.yacht_contracts'::regclass
      and tgname = 'bluedeck_contract_00_delete_guard'
      and not tgisinternal
  ) or not exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.yacht_contracts'::regclass
      and tgname = 'bluedeck_guard_signed_contract_delete'
      and not tgisinternal
  ) then
    raise exception 'Signed-contract delete guards must remain on yacht_contracts';
  end if;
end;
$test$;

rollback;
