-- Contract Studio was removed from the product (PR #57). Close the remaining
-- user write paths to the contract tables so no client can create or change a
-- contract any more.
--
-- Deliberately NOT changed:
--   * no rows, tables, columns, functions, triggers or policies are dropped;
--   * signed and sent contracts stay as immutable audit records, still guarded
--     by bluedeck_contract_00_delete_guard / bluedeck_guard_signed_contract_delete;
--   * SELECT stays, so a party can still be shown its own records if needed;
--   * DELETE stays exactly as before (the guards still allow only unsent
--     drafts), so yacht and account clean-up behave as today;
--   * service_role keeps full privileges for maintenance and retention jobs.
--
-- Foreign-key actions and SECURITY DEFINER functions run as the table owner,
-- so they are not affected by these grants.
--
-- Safe to re-run. Rollback: see
-- supabase/rollbacks/20261227130000_lock_retired_contract_writes.rollback.sql

begin;

revoke insert, update on table public.yacht_contracts
  from public, anon, authenticated;

do $block$
begin
  -- Legacy table; already write-locked by 20260808101636 on the live project.
  if to_regclass('public.crew_contracts') is not null then
    execute
      'revoke insert, update on table public.crew_contracts '
      'from public, anon, authenticated';
  end if;
end;
$block$;

commit;
