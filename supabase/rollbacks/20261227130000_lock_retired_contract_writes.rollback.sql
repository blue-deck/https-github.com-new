-- Rollback for 20261227130000_lock_retired_contract_writes.sql
-- Restores the user write grants that existed before the lock. Run only if
-- Contract Studio is brought back. Does not touch any data.

begin;

grant insert, update on table public.yacht_contracts to authenticated;

-- crew_contracts is intentionally NOT re-granted: its user writes were already
-- revoked by 20260808101636_contract_recipient_integrity.sql, before this lock.

commit;
