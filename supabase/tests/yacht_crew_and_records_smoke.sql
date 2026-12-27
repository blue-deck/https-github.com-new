-- Transactional check of the yacht, crew, checklist and document workflows.
-- Isolated accounts and rows are rolled back at the end.

begin;

set local timezone = 'UTC';

create function pg_temp.as_member(p_key text) returns void
language plpgsql as $$
declare
  member_id text := current_setting('bluedeck_smoke.' || p_key);
begin
  perform set_config('request.jwt.claim.sub', member_id, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', member_id,
      'role', 'authenticated',
      'session_id', current_setting('bluedeck_smoke.' || p_key || '_session'),
      'amr', jsonb_build_array(jsonb_build_object('method', 'password'))
    )::text,
    true
  );
  perform set_config('role', 'authenticated', true);
end;
$$;

create function pg_temp.as_server() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end;
$$;

create function pg_temp.as_database() returns void
language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function pg_temp.setting(p_key text) returns uuid
language sql stable as $$
  select current_setting('bluedeck_smoke.' || p_key)::uuid;
$$;

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

create function pg_temp.invite(
  p_crew_id text,
  p_email text,
  p_token uuid default gen_random_uuid(),
  p_yacht text default 'yacht',
  p_position text default 'Deckhand'
) returns jsonb
language sql as $$
  select public.bluedeck_issue_crew_invitation(
    pg_temp.setting('captain'),
    pg_temp.setting(p_yacht),
    p_crew_id,
    p_email,
    p_position,
    'Deck',
    p_token::text,
    'https://www.bluedeck.app/invitations/' || p_token::text
  );
$$;

do $seed$
declare
  person record;
  person_id uuid;
  session_id uuid;
begin
  for person in
    select *
    from (values
      ('captain', 'captain'),
      ('stranger', 'captain'),
      ('deckhand', 'crew'),
      ('steward', 'crew'),
      ('admin', 'crew')
    ) as people(key, account_role)
  loop
    person_id := gen_random_uuid();
    session_id := gen_random_uuid();
    insert into auth.users (
      id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    )
    values (
      person_id, 'authenticated', 'authenticated',
      person.key || '-' || person_id || '@example.invalid', '', now(),
      case
        when person.key = 'admin' then '{"bluedeck_admin": true}'::jsonb
        else '{}'::jsonb
      end,
      jsonb_build_object('role', person.account_role, 'full_name', person.key),
      now(), now()
    );
    insert into private.bluedeck_account_provisioning (
      user_id, state, failure_code
    ) values (person_id, 'ready', '');
    insert into auth.sessions (id, user_id, created_at, updated_at)
    values (session_id, person_id, now(), now());
    insert into public.profiles (id, email, full_name, role)
    values (
      person_id, person.key || '-' || person_id || '@example.invalid',
      person.key, person.account_role
    )
    on conflict (id) do nothing;
    insert into public.marketplace_entitlements (
      user_id, account_role, entitlement_source, posting_status
    )
    values (person_id, person.account_role, 'self_service', 'enabled')
    on conflict (user_id) do update
    set account_role = excluded.account_role,
        posting_status = excluded.posting_status;
    perform set_config('bluedeck_smoke.' || person.key, person_id::text, true);
    perform set_config(
      'bluedeck_smoke.' || person.key || '_session', session_id::text, true
    );

    if person.account_role = 'crew' then
      insert into public.crew_profiles (
        user_id, public_crew_id, full_name, email, current_position, status
      )
      values (
        person_id, 'SMK-' || upper(left(person_id::text, 8)), person.key,
        person.key || '-' || person_id || '@example.invalid', 'Deckhand',
        'active'
      )
      on conflict do nothing;
      perform set_config(
        'bluedeck_smoke.' || person.key || '_profile',
        (
          select profile.id::text
          from public.crew_profiles as profile
          where profile.user_id = person_id
        ),
        true
      );
      perform set_config(
        'bluedeck_smoke.' || person.key || '_crew_id',
        (
          select profile.public_crew_id
          from public.crew_profiles as profile
          where profile.user_id = person_id
        ),
        true
      );
    end if;
  end loop;

  perform set_config('bluedeck_smoke.yacht', gen_random_uuid()::text, true);
  perform set_config('bluedeck_smoke.tender', gen_random_uuid()::text, true);
  insert into public.yachts (id, name, flag, owner_id)
  values
    (
      pg_temp.setting('yacht'), 'Smoke Records', 'Malta',
      pg_temp.setting('captain')
    ),
    (
      pg_temp.setting('tender'), 'Smoke Tender', 'Malta',
      pg_temp.setting('captain')
    );
end;
$seed$;

-- Invitations ---------------------------------------------------------------

do $invitations$
declare
  issued jsonb;
  renewed jsonb;
  result jsonb;
  listed jsonb;
  first_id uuid;
  renewed_token uuid := gen_random_uuid();
  stand_in uuid;
  crew_id text := current_setting('bluedeck_smoke.deckhand_crew_id');
  opened_access uuid;
  later_yacht uuid := gen_random_uuid();
  refused boolean;
begin
  perform pg_temp.as_database();
  perform pg_temp.expect(
    not exists (
      select 1 from public.employer_access
      where yacht_id = pg_temp.setting('yacht')
    ),
    'A new yacht already carries an access decision.'
  );

  -- The first invitation opens the yacht; nobody has to approve it.
  perform pg_temp.as_server();
  issued := pg_temp.invite(crew_id, null);
  first_id := (issued ->> 'id')::uuid;
  perform pg_temp.as_database();
  select access.id into opened_access
  from public.employer_access as access
  where access.yacht_id = pg_temp.setting('yacht')
    and access.status = 'verified'
    and access.can_post_jobs;
  perform pg_temp.expect(
    opened_access is not null
      and (
        select array_agg(event.action)
        from public.employer_access_events as event
        where event.access_id = opened_access
      ) = array['opened'],
    'The first invitation did not open the yacht exactly once.'
  );

  -- An administrator can pause a captain; nobody else can.
  perform pg_temp.as_server();
  perform pg_temp.invite(
    current_setting('bluedeck_smoke.steward_crew_id'), null,
    gen_random_uuid(), 'tender'
  );
  refused := false;
  begin
    perform public.bluedeck_set_yacht_suspension(
      pg_temp.setting('captain'), pg_temp.setting('yacht'), true, 'Smoke'
    );
  exception when insufficient_privilege then refused := true;
  end;
  perform pg_temp.expect(refused, 'A captain changed the pause of a yacht.');
  refused := false;
  begin
    perform public.bluedeck_list_yachts_for_admin(
      pg_temp.setting('captain'), '', 10
    );
  exception when insufficient_privilege then refused := true;
  end;
  perform pg_temp.expect(refused, 'A captain listed the yachts of others.');
  result := public.bluedeck_set_yacht_suspension(
    pg_temp.setting('admin'), pg_temp.setting('yacht'), true, '  '
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'note_required', 'A yacht was paused without reason.'
  );
  result := public.bluedeck_set_yacht_suspension(
    pg_temp.setting('admin'), gen_random_uuid(), true, 'Smoke'
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_found', 'An unknown yacht was paused.'
  );
  result := public.bluedeck_set_yacht_suspension(
    pg_temp.setting('admin'), pg_temp.setting('yacht'), true, 'Smoke'
  );
  listed := public.bluedeck_list_yachts_for_admin(
    pg_temp.setting('admin'), 'smoke RECORDS', 10
  );
  perform pg_temp.expect(
    (result ->> 'ok')::boolean
      and jsonb_array_length(listed) = 1
      and (listed -> 0 ->> 'paused')::boolean
      and listed -> 0 ->> 'pause_reason' = 'Smoke'
      and listed -> 0 ->> 'captain_name' = 'captain',
    'A paused yacht is not listed with its reason.'
  );
  listed := public.bluedeck_list_yachts_for_admin(
    pg_temp.setting('admin'), 'smoke tender', 10
  );
  perform pg_temp.expect(
    (listed -> 0 ->> 'paused')::boolean,
    'A pause does not count for every yacht of the captain.'
  );
  perform pg_temp.expect(
    public.bluedeck_list_yachts_for_admin(
      pg_temp.setting('admin'), 'smoke_records', 10
    ) = '[]'::jsonb,
    'A search character was read as a placeholder.'
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (
      select status from public.crew_invitations where id = first_id
    ) = 'revoked'
      and not exists (
        select 1 from public.crew_invitations
        where invited_by = pg_temp.setting('captain') and status = 'pending'
      ),
    'Pausing a captain left an invitation open.'
  );

  -- A paused captain stays paused until an administrator decides otherwise,
  -- also with a yacht that was added later.
  insert into public.yachts (id, name, flag, owner_id)
  values (later_yacht, 'Smoke Later', 'Malta', pg_temp.setting('captain'));
  perform set_config('bluedeck_smoke.later', later_yacht::text, true);
  perform pg_temp.as_server();
  refused := false;
  begin
    perform pg_temp.invite(crew_id, null);
  exception when insufficient_privilege then refused := true;
  end;
  perform pg_temp.expect(refused, 'A paused captain could still invite crew.');
  refused := false;
  begin
    perform pg_temp.invite(crew_id, null, gen_random_uuid(), 'later');
  exception when insufficient_privilege then refused := true;
  end;
  perform pg_temp.expect(refused, 'Another yacht was a way around the pause.');
  result := public.bluedeck_delete_yacht(
    pg_temp.setting('captain'), later_yacht, 'Smoke Later'
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'paused', 'A paused captain deleted a yacht.'
  );
  perform pg_temp.as_database();
  refused := false;
  begin
    update public.employer_access
    set status = 'verified', reviewed_by = null
    where id = opened_access;
  exception when not_null_violation then refused := true;
  end;
  perform pg_temp.expect(refused, 'A suspended yacht opened by itself.');
  perform pg_temp.as_server();
  result := public.bluedeck_set_yacht_suspension(
    pg_temp.setting('admin'), pg_temp.setting('yacht'), false, ''
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (result ->> 'ok')::boolean
      and (
        select status = 'verified' and reviewed_by = pg_temp.setting('admin')
        from public.employer_access where id = opened_access
      )
      and not exists (
        select 1 from public.employer_access
        where user_id = pg_temp.setting('captain') and status <> 'verified'
      ),
    'An administrator could not end a pause.'
  );
  perform pg_temp.as_server();
  issued := pg_temp.invite(crew_id, null, gen_random_uuid(), 'later');
  perform pg_temp.expect(
    issued ? 'id', 'A yacht that was added during the pause stayed closed.'
  );
  result := public.bluedeck_delete_yacht(
    pg_temp.setting('captain'), later_yacht, 'Smoke Later'
  );
  perform pg_temp.expect(
    (result ->> 'ok')::boolean, 'A yacht could not be deleted after the pause.'
  );
  -- An account that may not invite anybody has nothing to pause.
  perform pg_temp.as_database();
  insert into public.yachts (id, name, flag, owner_id)
  values (later_yacht, 'Smoke Stranger', 'Malta', pg_temp.setting('stranger'));
  update public.marketplace_entitlements
  set posting_status = 'suspended', suspension_reason = 'Smoke'
  where user_id = pg_temp.setting('stranger');
  perform pg_temp.as_server();
  result := public.bluedeck_set_yacht_suspension(
    pg_temp.setting('admin'), later_yacht, true, 'Smoke'
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_changed',
    'A pause that did not happen was reported as saved.'
  );
  perform pg_temp.as_database();
  update public.marketplace_entitlements
  set posting_status = 'enabled'
  where user_id = pg_temp.setting('stranger');
  delete from public.yachts where id = later_yacht;

  -- Cancelling gives the reserved place back.
  perform pg_temp.as_server();
  issued := pg_temp.invite(crew_id, null);
  first_id := (issued ->> 'id')::uuid;
  result := public.bluedeck_cancel_crew_invitation(
    pg_temp.setting('stranger'), first_id
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_found',
    'Another captain could reach an invitation.'
  );
  result := public.bluedeck_cancel_crew_invitation(
    pg_temp.setting('captain'), first_id
  );
  perform pg_temp.expect((result ->> 'ok')::boolean, 'Cancelling failed.');
  result := public.bluedeck_cancel_crew_invitation(
    pg_temp.setting('captain'), first_id
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_pending', 'An invitation was cancelled twice.'
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    not exists (
      select 1 from public.yacht_crew_memberships
      where yacht_id = pg_temp.setting('yacht')
    ),
    'A cancelled invitation left a place on the crew list.'
  );

  -- Sending again closes the old link and opens a new one.
  perform pg_temp.as_server();
  issued := pg_temp.invite(crew_id, null);
  first_id := (issued ->> 'id')::uuid;
  renewed := public.bluedeck_renew_crew_invitation(
    pg_temp.setting('captain'), first_id, renewed_token::text,
    'https://www.bluedeck.app/invitations/' || renewed_token::text
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (renewed ->> 'ok')::boolean
      and (
        select status from public.crew_invitations where id = first_id
      ) = 'revoked'
      and (
        select count(*) from public.crew_invitations
        where yacht_id = pg_temp.setting('yacht') and status = 'pending'
          and token = renewed_token::text
      ) = 1,
    'Sending an invitation again did not replace the earlier link.'
  );

  -- Only the invited person sees the invitation, with the yacht and captain.
  perform pg_temp.as_server();
  perform pg_temp.expect(
    (
      select count(*) = 1
        and bool_and(
          waiting.token = renewed_token::text
          and waiting.yacht_name <> ''
          and waiting.captain_name <> ''
        )
      from public.bluedeck_list_crew_invitations(
        pg_temp.setting('deckhand')
      ) as waiting
    ),
    'The invited person cannot see who invited them.'
  );
  perform pg_temp.expect(
    not exists (
      select 1
      from public.bluedeck_list_crew_invitations(
        pg_temp.setting('steward')
      ) as waiting
      where waiting.token = renewed_token::text
    ),
    'Somebody else can see the invitation.'
  );

  -- Only the invited person can answer.
  result := public.bluedeck_decline_crew_invitation(
    renewed_token::text, pg_temp.setting('steward')
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'forbidden', 'Somebody else declined an invitation.'
  );
  result := public.bluedeck_decline_crew_invitation(
    renewed_token::text, pg_temp.setting('deckhand')
  );
  perform pg_temp.expect((result ->> 'ok')::boolean, 'Declining failed.');
  perform pg_temp.expect(
    not exists (
      select 1
      from public.bluedeck_list_crew_invitations(pg_temp.setting('deckhand'))
    ),
    'A declined invitation is still waiting.'
  );
  result := public.bluedeck_accept_crew_invitation(
    renewed_token::text, pg_temp.setting('deckhand')
  );
  perform pg_temp.expect(
    not (result ->> 'ok')::boolean, 'A declined invitation was accepted.'
  );
  refused := false;
  begin
    perform pg_temp.invite(crew_id, null);
  exception when sqlstate 'BD001' then refused := true;
  end;
  perform pg_temp.expect(
    refused, 'Somebody who just declined was invited again.'
  );
  refused := false;
  begin
    perform pg_temp.invite(
      null,
      'deckhand-' || current_setting('bluedeck_smoke.deckhand') ||
        '@example.invalid'
    );
  exception when sqlstate 'BD001' then refused := true;
  end;
  perform pg_temp.expect(
    refused, 'Somebody who just declined was invited again by e-mail.'
  );
  perform pg_temp.as_database();
  select id into first_id
  from public.crew_invitations where token = renewed_token::text;
  perform pg_temp.as_server();
  refused := false;
  renewed_token := gen_random_uuid();
  begin
    perform public.bluedeck_renew_crew_invitation(
      pg_temp.setting('captain'), first_id, renewed_token::text,
      'https://www.bluedeck.app/invitations/' || renewed_token::text
    );
  exception when sqlstate 'BD001' then refused := true;
  end;
  perform pg_temp.expect(
    refused, 'Sending again was a way around the days of rest.'
  );
  perform pg_temp.as_database();
  alter table public.crew_invitations disable trigger user;
  update public.crew_invitations
  set declined_at = declined_at - interval '8 days'
  where id = first_id;
  alter table public.crew_invitations enable trigger user;

  -- After a week the captain may ask once more.
  perform pg_temp.as_server();
  issued := public.bluedeck_renew_crew_invitation(
    pg_temp.setting('captain'), first_id, renewed_token::text,
    'https://www.bluedeck.app/invitations/' || renewed_token::text
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (issued ->> 'ok')::boolean and (
      select status from public.crew_invitations where id = first_id
    ) = 'declined',
    'A declined invitation could not be sent again after a week.'
  );
  perform set_config(
    'bluedeck_smoke.accepted_token',
    (
      select token from public.crew_invitations
      where id = (issued ->> 'id')::uuid
    ),
    true
  );

  -- An address without an account gets one stand-in profile, not a pile.
  perform pg_temp.as_server();
  issued := pg_temp.invite(null, 'nobody-smoke@example.invalid');
  perform pg_temp.as_database();
  select crew_profile_id into stand_in
  from public.crew_invitations where id = (issued ->> 'id')::uuid;
  perform pg_temp.as_server();
  renewed_token := gen_random_uuid();
  renewed := public.bluedeck_renew_crew_invitation(
    pg_temp.setting('captain'), (issued ->> 'id')::uuid, renewed_token::text,
    'https://www.bluedeck.app/invitations/' || renewed_token::text
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (renewed ->> 'ok')::boolean
      and not exists (
        select 1 from public.crew_profiles where id = stand_in
      )
      and (
        select count(*)
        from private.crew_invitation_placeholders as placeholder
        inner join public.crew_profiles as profile
          on profile.id = placeholder.crew_profile_id
        where placeholder.yacht_id = pg_temp.setting('yacht')
      ) = 1
      and (
        select count(*) from public.yacht_crew_memberships
        where yacht_id = pg_temp.setting('yacht')
          and invited_email = 'nobody-smoke@example.invalid'
      ) = 1,
    'Sending an e-mail invitation again left an unused profile behind.'
  );
end;
$invitations$;

-- Checklists ----------------------------------------------------------------

create function pg_temp.new_checklist(
  p_frequency text,
  p_repeats boolean,
  p_tasks jsonb,
  p_due date default null
) returns uuid
language sql as $$
  select public.bluedeck_create_checklist(
    jsonb_build_object(
      'yacht_id', pg_temp.setting('yacht'),
      'title', '  Smoke ' || p_frequency || '  ',
      'department', 'Deck',
      'checklist_type', 'Safety',
      'assigned_to', pg_temp.setting('deckhand_profile'),
      'due_date', p_due,
      'recurrence_enabled', p_repeats,
      'recurrence_time_zone', 'Europe/Istanbul',
      'items', jsonb_build_object(
        'frequency', p_frequency,
        'captain_note', 'Follow the written procedure.',
        'source_template', 'manual',
        'summary', 'Smoke fixture.',
        'tasks', (
          select jsonb_agg(task.value ->> 'text' order by task.ordinality)
          from jsonb_array_elements(p_tasks) with ordinality
            as task(value, ordinality)
        )
      )
    ),
    p_tasks
  );
$$;

create function pg_temp.add_photo(p_task uuid, p_name text) returns text
language plpgsql as $$
declare
  photo_name text := pg_temp.setting('yacht')::text || '/' || p_task::text ||
    '/' || p_name;
begin
  insert into storage.objects (id, bucket_id, name, owner_id, metadata)
  values (
    gen_random_uuid(), 'task-photos', photo_name,
    current_setting('bluedeck_smoke.deckhand'), '{"size":0}'::jsonb
  );
  return photo_name;
end;
$$;

do $checklists$
declare
  result jsonb;
  once_id uuid;
  weekly_id uuid;
  daily_id uuid;
  first_task uuid := gen_random_uuid();
  second_task uuid := gen_random_uuid();
  daily_task uuid := gen_random_uuid();
  series_task uuid := gen_random_uuid();
  proof_name text;
  kept_name text;
  today date := (now() at time zone 'Europe/Istanbul')::date;
  copy_id uuid;
  copy_period text;
  refused boolean;
begin
  -- The crew member comes on board.
  perform pg_temp.as_server();
  result := public.bluedeck_accept_crew_invitation(
    current_setting('bluedeck_smoke.accepted_token'),
    pg_temp.setting('deckhand')
  );
  perform pg_temp.expect((result ->> 'ok')::boolean, 'Accepting failed.');
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (
      select status = 'active' and start_date = current_date
        and end_date is null
      from public.yacht_crew_memberships
      where yacht_id = pg_temp.setting('yacht')
        and crew_profile_id = pg_temp.setting('deckhand_profile')
    ),
    'A new stay has no start date.'
  );

  -- One call saves the checklist and its tasks in the written order.
  perform pg_temp.as_member('captain');
  once_id := pg_temp.new_checklist(
    'One-time', false,
    jsonb_build_array(
      jsonb_build_object('id', first_task, 'text', ' Check lines '),
      jsonb_build_object('id', second_task, 'text', 'Check fenders'),
      jsonb_build_object('text', 'Check anchor')
    ),
    today + 3
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (
      select array_agg(task_text order by created_at)
      from public.yacht_checklist_items where checklist_id = once_id
    ) = array['Check lines', 'Check fenders', 'Check anchor']
      and (
        select title from public.yacht_checklists where id = once_id
      ) = 'Smoke One-time',
    'A new checklist lost a task or its order.'
  );
  perform pg_temp.as_member('deckhand');
  refused := false;
  begin
    perform pg_temp.new_checklist(
      'One-time', false,
      jsonb_build_array(jsonb_build_object('text', 'Not allowed'))
    );
  exception when others then refused := true;
  end;
  perform pg_temp.expect(refused, 'A crew member created a checklist.');
  perform pg_temp.as_member('captain');
  refused := false;
  begin
    perform pg_temp.new_checklist('One-time', false, '[]'::jsonb);
  exception when invalid_parameter_value then refused := true;
  end;
  perform pg_temp.expect(refused, 'A checklist without tasks was saved.');

  -- A new date, and nothing for other captains.
  perform pg_temp.as_server();
  result := public.bluedeck_change_checklist(
    pg_temp.setting('stranger'), once_id, 'delete'
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_found', 'Another captain reached a checklist.'
  );
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), once_id, 'set_due_date', today + 5
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (result ->> 'ok')::boolean and (
      select due_date from public.yacht_checklists where id = once_id
    ) = today + 5,
    'The new date was not saved.'
  );

  -- Finished work can be sent back, only for the chosen tasks.
  proof_name := pg_temp.add_photo(first_task, 'after.jpg');
  perform pg_temp.as_member('deckhand');
  update public.yacht_checklist_items
  set completed = true
  where checklist_id = once_id;
  update public.yacht_checklists set status = 'completed' where id = once_id;
  perform pg_temp.as_server();
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), once_id, 'delete'
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_open', 'A finished checklist was deleted.'
  );
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), once_id, 'send_back', null,
    array[first_task, gen_random_uuid()], 'Too dark'
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'invalid_tasks', 'An unknown task was sent back.'
  );
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), once_id, 'send_back', null,
    array[second_task, second_task], '  Photo is too dark.  '
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (result ->> 'ok')::boolean and (
      select status = 'open' and completed_at is null
        and items ->> 'returned_note' = 'Photo is too dark.'
        and items ->> 'captain_note' = 'Follow the written procedure.'
      from public.yacht_checklists where id = once_id
    ) and (
      select array_agg(id)
      from public.yacht_checklist_items
      where checklist_id = once_id and not completed
    ) = array[second_task],
    'Sending a checklist back changed the wrong tasks.'
  );

  -- The crew can finish it again, and an open checklist can be deleted.
  perform pg_temp.as_member('deckhand');
  update public.yacht_checklist_items
  set completed = true where id = second_task;
  update public.yacht_checklists set status = 'completed' where id = once_id;
  perform pg_temp.as_server();
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), once_id, 'send_back', null, array[first_task]
  );
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), once_id, 'delete'
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (result ->> 'ok')::boolean
      and not exists (
        select 1 from public.yacht_checklists where id = once_id
      )
      and exists (
        select 1 from private.bluedeck_checklist_item_tombstones
        where item_id = first_task
          and yacht_id = pg_temp.setting('yacht')
      ),
    'Deleting an open checklist failed.'
  );

  -- Repeating checklists: due at the end of the period, no date of their own.
  perform pg_temp.as_member('captain');
  weekly_id := pg_temp.new_checklist(
    'Weekly', true, jsonb_build_array(jsonb_build_object('text', 'Weekly task'))
  );
  daily_id := pg_temp.new_checklist(
    'Daily', true,
    jsonb_build_array(jsonb_build_object('id', daily_task, 'text', 'Daily task'))
  );
  perform pg_temp.as_server();
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), daily_id, 'set_due_date', today + 1
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'repeating', 'A repeating checklist got its own date.'
  );
  perform pg_temp.as_database();
  perform private.bluedeck_renew_recurring_checklists(now() + interval '7 days');
  perform pg_temp.expect(
    (
      select count(*) = 1
        and bool_and(extract(isodow from due_date) = 7)
        and bool_and(due_date >= today + 7)
      from public.yacht_checklists where recurring_from = weekly_id
    ),
    'A weekly checklist is not due on the last day of its week.'
  );
  select id, recurrence_period into copy_id, copy_period
  from public.yacht_checklists where recurring_from = daily_id;
  perform pg_temp.expect(copy_id is not null, 'A daily copy is missing.');

  -- A deleted copy does not come back with the next hourly run.
  perform pg_temp.as_server();
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), copy_id, 'delete'
  );
  perform pg_temp.as_database();
  perform private.bluedeck_renew_recurring_checklists(now() + interval '7 days');
  perform pg_temp.expect(
    (result ->> 'ok')::boolean and not exists (
      select 1 from public.yacht_checklists where recurring_from = daily_id
    ),
    'A deleted copy of a repeating checklist came back.'
  );
  perform private.bluedeck_renew_recurring_checklists(now() + interval '8 days');
  select id into copy_id
  from public.yacht_checklists where recurring_from = daily_id;
  perform pg_temp.expect(
    copy_id is not null, 'Deleting one copy stopped the whole series.'
  );
  -- All of them were made at the same moment here, so set them apart.
  alter table public.yacht_checklists disable trigger user;
  update public.yacht_checklists as checklist
  set created_at = checklist.due_date
  where checklist.recurring_from in (weekly_id, daily_id);
  update public.yacht_checklists as checklist
  set created_at = checklist.created_at - interval '10 days'
  where checklist.id in (weekly_id, daily_id);
  alter table public.yacht_checklists enable trigger user;
  perform pg_temp.as_server();
  perform pg_temp.expect(
    (
      select array_agg(newest order by newest)
      from unnest(public.bluedeck_newest_repeating_checklists(
        pg_temp.setting('yacht')
      )) as newest
    ) = (
      select array_agg(latest.id order by latest.id)
      from (
        select distinct on (checklist.recurring_from) checklist.id
        from public.yacht_checklists as checklist
        where checklist.recurring_from in (weekly_id, daily_id)
        order by checklist.recurring_from, checklist.due_date desc
      ) as latest
    ),
    'The newest copy of every repeating checklist is not found.'
  );

  -- Deleting the first checklist ends its series and takes the photos along.
  perform pg_temp.as_member('captain');
  once_id := pg_temp.new_checklist(
    'Monthly', true,
    jsonb_build_array(jsonb_build_object('id', series_task, 'text', 'Series'))
  );
  perform pg_temp.as_database();
  proof_name := pg_temp.add_photo(series_task, 'after.jpg');
  perform private.bluedeck_renew_recurring_checklists(now() + interval '40 days');
  perform pg_temp.as_server();
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), once_id, 'delete'
  );
  perform pg_temp.as_database();
  perform private.bluedeck_renew_recurring_checklists(now() + interval '80 days');
  perform pg_temp.expect(
    (result ->> 'ok')::boolean
      and exists (
        select 1 from private.bluedeck_storage_deletion_queue
        where object_name = proof_name and reason = 'checklist_deleted'
      )
      and (
        select count(*) from public.yacht_checklists as checklist
        where checklist.yacht_id = pg_temp.setting('yacht')
          and exists (
            select 1 from public.yacht_checklist_items as item
            where item.checklist_id = checklist.id and item.task_text = 'Series'
          )
      ) = 1,
    'Deleting the first checklist of a series did not end it cleanly.'
  );
  select id into copy_id
  from public.yacht_checklists where recurring_from = daily_id
  order by created_at desc, id limit 1;

  -- After six months the pattern stays and the proof goes. The crew stores a
  -- proof photo in the folder of its task, without any other link.
  kept_name := pg_temp.add_photo(daily_task, 'before.jpg');
  proof_name := pg_temp.add_photo(daily_task, 'after.jpg');
  insert into private.bluedeck_task_photo_bindings (object_name, item_id)
  values (kept_name, daily_task)
  on conflict do nothing;
  update public.yacht_checklist_items
  set note = jsonb_build_object('before_photo_url', kept_name)::text
  where id = daily_task;
  update public.yacht_checklist_items
  set completed = true, completed_at = now() - interval '7 months',
      completed_by = current_setting('bluedeck_smoke.deckhand'),
      note = jsonb_build_object(
        'before_photo_url', kept_name, 'after_photo_url', proof_name
      )::text
  where id = daily_task;
  update public.yacht_checklists
  set status = 'completed', completed_at = now() - interval '7 months'
  where id = daily_id;
  perform private.bluedeck_run_retention_database_phase();
  perform pg_temp.expect(
    (
      select recurrence_enabled from public.yacht_checklists
      where id = daily_id
    )
      and (
        select completed_by is null
          and note::jsonb = jsonb_build_object('before_photo_url', kept_name)
        from public.yacht_checklist_items where id = daily_task
      )
      and exists (
        select 1 from private.bluedeck_storage_deletion_queue
        where object_name = proof_name and reason = 'checklist_retention'
      )
      and not exists (
        select 1 from private.bluedeck_task_photo_bindings
        where object_name = proof_name
      )
      and not exists (
        select 1 from private.bluedeck_storage_deletion_queue
        where object_name = kept_name
      ),
    'The storage period did not keep the pattern and remove the proof.'
  );

  -- Stopping works from every copy; afterwards the old pattern may go.
  perform pg_temp.as_server();
  result := public.bluedeck_change_checklist(
    pg_temp.setting('captain'), copy_id, 'stop_repeating'
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (result ->> 'changed')::boolean and not (
      select recurrence_enabled from public.yacht_checklists
      where id = daily_id
    ),
    'A repeating checklist could not be stopped from its copy.'
  );
  perform private.bluedeck_run_retention_database_phase();
  perform pg_temp.expect(
    not exists (select 1 from public.yacht_checklists where id = daily_id)
      and exists (select 1 from public.yacht_checklists where id = copy_id),
    'A stopped checklist did not follow the storage period.'
  );
  perform set_config('bluedeck_smoke.weekly', weekly_id::text, true);
end;
$checklists$;

-- IMO list, leaving and coming back ----------------------------------------

do $leaving$
declare
  result jsonb;
  crew_rows jsonb := jsonb_build_object('crew', jsonb_build_array(
    jsonb_build_object(
      'id', 'crew-' || current_setting('bluedeck_smoke.deckhand_profile'),
      'familyName', 'DECKHAND'
    ),
    jsonb_build_object(
      'id', 'crew-' || current_setting('bluedeck_smoke.steward_profile'),
      'familyName', 'NEVER ON BOARD'
    ),
    jsonb_build_object('id', 'manual-1', 'familyName', 'GUEST')
  ));
  stay_id uuid;
  visible integer;
begin
  perform pg_temp.as_server();
  result := public.bluedeck_save_imo_crew_list(
    pg_temp.setting('stranger'), pg_temp.setting('yacht'), crew_rows, 0
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_found', 'Another captain saved the IMO list.'
  );
  result := public.bluedeck_save_imo_crew_list(
    pg_temp.setting('captain'), pg_temp.setting('yacht'), crew_rows, 0
  );
  perform pg_temp.expect(
    (result ->> 'revision')::integer = 1, 'The IMO list was not saved.'
  );
  perform pg_temp.expect(
    public.bluedeck_read_imo_crew_list(
      pg_temp.setting('captain'), pg_temp.setting('yacht')
    ) #> '{draft,crew}' = jsonb_build_array(
      crew_rows #> '{crew,0}', crew_rows #> '{crew,2}'
    ),
    'The IMO list keeps somebody who is not on board.'
  );
  -- The answer got lost and the same list arrives once more.
  result := public.bluedeck_save_imo_crew_list(
    pg_temp.setting('captain'), pg_temp.setting('yacht'), crew_rows, 0
  );
  perform pg_temp.expect(
    (result ->> 'ok')::boolean and (result ->> 'revision')::integer = 1,
    'A list that was saved already is reported as a conflict.'
  );
  result := public.bluedeck_save_imo_crew_list(
    pg_temp.setting('captain'), pg_temp.setting('yacht'),
    jsonb_set(crew_rows, '{crew,2,familyName}', '"OTHER"'), 0
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'changed' and (result ->> 'revision')::integer = 1,
    'An outdated window replaced the IMO list.'
  );
  perform pg_temp.expect(
    public.bluedeck_read_imo_crew_list(
      pg_temp.setting('stranger'), pg_temp.setting('yacht')
    ) is null,
    'Another captain read the IMO list.'
  );

  perform pg_temp.as_member('deckhand');
  select count(*) into visible
  from public.yachts where id = pg_temp.setting('yacht');
  perform pg_temp.expect(visible = 1, 'Crew on board cannot see the yacht.');

  perform pg_temp.as_database();
  select id into stay_id
  from public.yacht_crew_memberships
  where yacht_id = pg_temp.setting('yacht')
    and crew_profile_id = pg_temp.setting('deckhand_profile');
  perform pg_temp.as_server();
  result := public.bluedeck_end_yacht_membership(
    pg_temp.setting('stranger'), stay_id
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_found', 'Another captain removed crew.'
  );
  result := public.bluedeck_end_yacht_membership(
    pg_temp.setting('deckhand'), stay_id
  );
  perform pg_temp.expect(
    (result ->> 'ok')::boolean and (result ->> 'left_by_member')::boolean,
    'A crew member could not leave the yacht.'
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (
      select status = 'inactive' and end_date = current_date
        and start_date = current_date
      from public.yacht_crew_memberships where id = stay_id
    )
      and not (
        select recurrence_enabled from public.yacht_checklists
        where id = pg_temp.setting('weekly')
      )
      and (
        select draft -> 'crew' = '[{"id":"manual-1","familyName":"GUEST"}]'
          and revision = 2
        from public.yacht_imo_crew_lists
        where yacht_id = pg_temp.setting('yacht')
      ),
    'Leaving did not close the stay, the repeating list and the IMO row.'
  );
  perform pg_temp.as_member('deckhand');
  select count(*) into visible
  from public.yachts where id = pg_temp.setting('yacht');
  perform pg_temp.expect(visible = 0, 'Former crew can still see the yacht.');

  -- A cancelled second invitation leaves the first stay in the history.
  perform pg_temp.as_server();
  result := pg_temp.invite(
    current_setting('bluedeck_smoke.deckhand_crew_id'), null,
    gen_random_uuid(), 'yacht', 'Bosun'
  );
  perform public.bluedeck_cancel_crew_invitation(
    pg_temp.setting('captain'), (result ->> 'id')::uuid
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (
      select status = 'inactive' and end_date = current_date
        and "position" = 'Deckhand'
      from public.yacht_crew_memberships where id = stay_id
    ),
    'A cancelled invitation changed an earlier stay.'
  );

  -- Coming back counts with the new position. However a stay ends, the
  -- passport details leave the saved list.
  perform pg_temp.as_server();
  result := pg_temp.invite(
    current_setting('bluedeck_smoke.deckhand_crew_id'), null,
    gen_random_uuid(), 'yacht', 'Bosun'
  );
  perform pg_temp.as_database();
  perform set_config(
    'bluedeck_smoke.accepted_token',
    (
      select token from public.crew_invitations
      where id = (result ->> 'id')::uuid
    ),
    true
  );
  perform pg_temp.as_server();
  result := public.bluedeck_accept_crew_invitation(
    current_setting('bluedeck_smoke.accepted_token'),
    pg_temp.setting('deckhand')
  );
  perform public.bluedeck_save_imo_crew_list(
    pg_temp.setting('captain'), pg_temp.setting('yacht'), crew_rows, 2
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (
      select status = 'active' and "position" = 'Bosun' and end_date is null
      from public.yacht_crew_memberships where id = stay_id
    )
      and (
        select jsonb_array_length(draft -> 'crew') = 2 and revision = 3
        from public.yacht_imo_crew_lists
        where yacht_id = pg_temp.setting('yacht')
      ),
    'Somebody who came back is not on board with the new position.'
  );
  update public.yacht_crew_memberships set status = 'inactive'
  where id = stay_id;
  perform pg_temp.expect(
    (
      select draft -> 'crew' = '[{"id":"manual-1","familyName":"GUEST"}]'
      from public.yacht_imo_crew_lists
      where yacht_id = pg_temp.setting('yacht')
    ),
    'The passport details of a former crew member stayed in the IMO list.'
  );

  -- Somebody is on board when the yacht itself is deleted.
  update public.yacht_crew_memberships set status = 'active'
  where id = stay_id;
  perform pg_temp.as_server();
  perform public.bluedeck_save_imo_crew_list(
    pg_temp.setting('captain'), pg_temp.setting('yacht'), crew_rows, 4
  );
end;
$leaving$;

-- Files of documents --------------------------------------------------------

do $files$
declare
  target_yacht uuid := pg_temp.setting('yacht');
  other_yacht uuid := gen_random_uuid();
  target_profile uuid := pg_temp.setting('steward_profile');
  shared_paper uuid := gen_random_uuid();
  second_paper uuid := gen_random_uuid();
  certificate uuid := gen_random_uuid();
begin
  perform pg_temp.as_database();
  insert into public.yachts (id, name, flag, owner_id)
  values (other_yacht, 'Smoke Other', 'Malta', pg_temp.setting('stranger'));
  insert into storage.objects (id, bucket_id, name, owner_id, metadata)
  select
    gen_random_uuid(), file.bucket, file.name,
    current_setting('bluedeck_smoke.captain'), '{"size":0}'::jsonb
  from (values
    ('documents', target_yacht || '/shared.pdf'),
    ('documents', target_yacht || '/old.pdf'),
    ('documents', target_yacht || '/new.pdf'),
    ('documents', other_yacht || '/foreign.pdf'),
    ('crew-documents', target_profile || '/certificate.pdf')
  ) as file(bucket, name);
  insert into public.yacht_documents (id, yacht_id, title, file_url)
  values
    (shared_paper, target_yacht, 'First', target_yacht || '/shared.pdf'),
    (
      second_paper, target_yacht, 'Second',
      'https://example.invalid/storage/v1/object/public/documents/'
        || target_yacht || '/old.pdf?token=1'
    );
  insert into public.crew_documents (id, crew_profile_id, document_type, file_url)
  values (
    certificate, target_profile, 'Passport', target_profile || '/certificate.pdf'
  );

  -- Changing something else, or a file of somebody else, deletes nothing.
  update public.yacht_documents set title = 'Renamed' where id = second_paper;
  update public.yacht_documents
  set file_url = other_yacht || '/foreign.pdf' where id = shared_paper;
  update public.yacht_documents
  set file_url = target_yacht || '/shared.pdf' where id = shared_paper;
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_storage_deletion_queue
      where reason = 'document_deleted'
        and source_id in (second_paper, certificate)
    )
      and not exists (
        select 1 from private.bluedeck_storage_deletion_queue
        where object_name = other_yacht || '/foreign.pdf'
      ),
    'A document file was deleted although it is still needed.'
  );

  update public.yacht_documents
  set file_url = target_yacht || '/new.pdf' where id = second_paper;
  delete from public.crew_documents where id = certificate;
  perform pg_temp.expect(
    (
      select array_agg(object_name order by object_name)
      from private.bluedeck_storage_deletion_queue
      where reason = 'document_deleted'
        and source_id in (second_paper, certificate)
    ) = (
      select array_agg(name order by name)
      from (values
        (target_yacht || '/old.pdf'), (target_profile || '/certificate.pdf')
      ) as expected(name)
    ),
    'A replaced or deleted document left its file behind.'
  );
  delete from public.yacht_documents where id in (shared_paper, second_paper);
end;
$files$;

-- Documents and deleting a yacht --------------------------------------------

do $deleting$
declare
  result jsonb;
  refused boolean := false;
  new_document uuid := gen_random_uuid();
  target_yacht uuid := pg_temp.setting('yacht');
begin
  perform pg_temp.as_database();
  insert into public.yacht_documents (id, yacht_id, title)
  values (new_document, target_yacht, 'Smoke certificate');
  perform pg_temp.expect(
    (
      select visibility from public.yacht_documents where id = new_document
    ) = 'captain',
    'A new yacht document is not private.'
  );
  begin
    update public.yacht_documents
    set visibility = 'everyone' where id = new_document;
  exception when check_violation then refused := true;
  end;
  perform pg_temp.expect(refused, 'An unknown document audience was saved.');

  insert into storage.objects (id, bucket_id, name, owner_id, metadata)
  values
    (
      gen_random_uuid(), 'documents', target_yacht || '/smoke/file.pdf',
      current_setting('bluedeck_smoke.captain'), '{"size":0}'::jsonb
    ),
    (
      gen_random_uuid(), 'yacht-photos',
      current_setting('bluedeck_smoke.captain') || '/' || target_yacht ||
        '/' || gen_random_uuid() || '.jpg',
      current_setting('bluedeck_smoke.captain'), '{"size":0}'::jsonb
    );
  update public.crew_profiles as profile
  set yacht_id = pg_temp.setting('yacht')
  where profile.id = pg_temp.setting('steward_profile');

  perform pg_temp.as_member('captain');
  refused := false;
  begin
    delete from public.yachts where id = pg_temp.setting('yacht');
  exception when insufficient_privilege then refused := true;
  end;
  perform pg_temp.expect(refused, 'A yacht row was deleted without its files.');

  perform pg_temp.as_server();
  result := public.bluedeck_delete_yacht(
    pg_temp.setting('stranger'), target_yacht, 'Smoke Records'
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'not_found', 'Another captain deleted a yacht.'
  );
  result := public.bluedeck_delete_yacht(
    pg_temp.setting('captain'), target_yacht, 'Smoke'
  );
  perform pg_temp.expect(
    result ->> 'reason' = 'name_mismatch',
    'A yacht was deleted without its name.'
  );
  result := public.bluedeck_delete_yacht(
    pg_temp.setting('captain'), target_yacht, ' smoke records '
  );
  perform pg_temp.as_database();
  perform pg_temp.expect(
    (result ->> 'ok')::boolean
      and not exists (select 1 from public.yachts where id = target_yacht)
      and not exists (
        select 1 from public.yacht_checklists as checklist
        where checklist.yacht_id = pg_temp.setting('yacht')
      )
      and not exists (
        select 1 from public.yacht_imo_crew_lists as list
        where list.yacht_id = pg_temp.setting('yacht')
      )
      and (
        select count(distinct bucket_id)
        from private.bluedeck_storage_deletion_queue
        where source_id = pg_temp.setting('yacht')
          and reason = 'yacht_deleted'
      ) >= 2,
    'Deleting a yacht left records behind.'
  );
  perform pg_temp.expect(
    (
      select count(*) from public.crew_profiles as profile
      where profile.id in (
        pg_temp.setting('deckhand_profile'), pg_temp.setting('steward_profile')
      )
        and profile.yacht_id is null
    ) = 2,
    'Deleting a yacht deleted the profile of a crew member.'
  );
end;
$deleting$;

-- Who may call what ---------------------------------------------------------

do $permissions$
declare
  signature text;
begin
  foreach signature in array array[
    'public.bluedeck_issue_crew_invitation(uuid,uuid,text,text,text,text,text,text)',
    'public.bluedeck_cancel_crew_invitation(uuid,uuid)',
    'public.bluedeck_renew_crew_invitation(uuid,uuid,text,text)',
    'public.bluedeck_decline_crew_invitation(text,uuid)',
    'public.bluedeck_list_crew_invitations(uuid)',
    'public.bluedeck_end_yacht_membership(uuid,uuid)',
    'public.bluedeck_delete_yacht(uuid,uuid,text)',
    'public.bluedeck_read_imo_crew_list(uuid,uuid)',
    'public.bluedeck_save_imo_crew_list(uuid,uuid,jsonb,integer)',
    'public.bluedeck_change_checklist(uuid,uuid,text,date,uuid[],text)',
    'public.bluedeck_newest_repeating_checklists(uuid)',
    'public.bluedeck_list_yachts_for_admin(uuid,text,integer)',
    'public.bluedeck_set_yacht_suspension(uuid,uuid,boolean,text)'
  ]
  loop
    if has_function_privilege('anon', signature, 'EXECUTE')
      or has_function_privilege('authenticated', signature, 'EXECUTE')
      or not has_function_privilege('service_role', signature, 'EXECUTE')
    then
      raise exception 'Only the server may call %.', signature;
    end if;
  end loop;
  if has_function_privilege(
      'anon', 'public.bluedeck_create_checklist(jsonb,jsonb)', 'EXECUTE'
    )
    or not has_function_privilege(
      'authenticated', 'public.bluedeck_create_checklist(jsonb,jsonb)',
      'EXECUTE'
    )
    or (
      select prosecdef from pg_proc
      where oid = 'public.bluedeck_create_checklist(jsonb,jsonb)'::regprocedure
    )
  then
    raise exception 'Creating a checklist must use the rights of the captain.';
  end if;
  if has_table_privilege(
      'authenticated', 'public.yacht_imo_crew_lists', 'SELECT'
    )
    or has_table_privilege('anon', 'public.yacht_imo_crew_lists', 'SELECT')
    or not (
      select relrowsecurity from pg_class
      where oid = 'public.yacht_imo_crew_lists'::regclass
    )
  then
    raise exception 'Saved IMO crew lists are readable without the server.';
  end if;
end;
$permissions$;

rollback;
