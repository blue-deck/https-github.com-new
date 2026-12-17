-- Deleting a checklist cascades to its tasks. By then the parent row is no
-- longer visible, so the task guard rejected every such delete with 23503
-- "Checklist task parent does not exist." and no open checklist with tasks
-- could be deleted. The rule that completed checklists cannot be deleted
-- is unchanged.
begin;

create or replace function private.bluedeck_guard_checklist_delete_integrity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if private.bluedeck_is_internal_checklist_actor() then
    return old;
  end if;

  if lower(btrim(coalesce(old.status, ''))) = 'completed'
    or old.completed_at is not null
  then
    raise exception using
      errcode = '42501',
      message = 'Completed checklists may be purged only by BlueDeck retention.';
  end if;

  -- Record the task identifiers with their yacht while the parent is still
  -- visible, as the retention job does. The task guard then keeps these rows.
  insert into private.bluedeck_checklist_item_tombstones (
    item_id,
    yacht_id,
    deleted_by,
    source
  )
  select item.id, old.yacht_id, auth.uid(), 'item-delete'
  from public.yacht_checklist_items as item
  where item.checklist_id = old.id
  on conflict (item_id) do nothing;

  return old;
end;
$function$;

create or replace function private.bluedeck_guard_checklist_item_delete_integrity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  source_yacht_id uuid;
  source_status text;
  source_completed_at timestamptz;
  internal_actor boolean;
begin
  internal_actor := private.bluedeck_is_internal_checklist_actor();

  if internal_actor then
    select checklist.yacht_id
    into source_yacht_id
    from public.yacht_checklists as checklist
    where checklist.id = old.checklist_id;
  else
    select checklist.yacht_id, checklist.status, checklist.completed_at
    into source_yacht_id, source_status, source_completed_at
    from public.yacht_checklists as checklist
    where checklist.id = old.checklist_id
    for share;

    -- The foreign key guarantees a parent, so a missing one means this delete
    -- cascades from a checklist whose own guard has already approved it.
    if found and (
      lower(btrim(coalesce(source_status, ''))) = 'completed'
      or source_completed_at is not null
    ) then
      raise exception using
        errcode = '42501',
        message = 'Completed checklist tasks may be purged only by BlueDeck retention.';
    end if;
  end if;

  insert into private.bluedeck_checklist_item_tombstones (
    item_id,
    yacht_id,
    deleted_by,
    source
  )
  values (
    old.id,
    source_yacht_id,
    auth.uid(),
    'item-delete'
  )
  on conflict (item_id) do nothing;

  return old;
end;
$function$;

commit;
