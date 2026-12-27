-- Owner decision (2026-12-27): remove everything left of the retired Contract
-- Studio from the database. All remaining rows were test data. The tables'
-- triggers, policies, indexes and foreign keys are removed with the tables;
-- the helper and guard functions and the membership key that existed only for
-- the contract foreign key are removed explicitly. Nothing else depends on them.

begin;

drop table if exists public.yacht_contracts;
drop table if exists public.crew_contracts;

drop function if exists private.bluedeck_guard_contract_integrity();
drop function if exists private.bluedeck_guard_contract_delete();
drop function if exists private.bluedeck_guard_contract_update();
drop function if exists private.bluedeck_guard_crew_contract_update();
drop function if exists private.bluedeck_guard_signed_contract_delete();
drop function if exists private.bluedeck_is_contract_party(uuid, uuid);

alter table public.yacht_crew_memberships
  drop constraint if exists yacht_memberships_contract_identity_key;

commit;
