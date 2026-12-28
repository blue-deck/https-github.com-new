-- Transactional check of the notifications: who is told what, what no longer
-- counts, and how it reaches a device or an e-mail address. Isolated accounts
-- and rows are rolled back at the end.

begin;

select set_config('request.jwt.claims', '{"role":"service_role"}', true);

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

-- The error of a command, or 'accepted'.
create function pg_temp.refusal(p_command text) returns text
language plpgsql as $$
begin
  execute p_command;
  return 'accepted';
exception when others then
  return sqlstate;
end;
$$;

create function pg_temp.keep(p_name text, p_value uuid) returns uuid
language sql as $$
  select set_config('notes.' || p_name, p_value::text, true)::uuid;
$$;

create function pg_temp.kept(p_name text) returns uuid
language sql as $$
  select current_setting('notes.' || p_name)::uuid;
$$;

create function pg_temp.address(p_person uuid) returns text
language sql as $$
  select 'notes-' || p_person || '@example.invalid';
$$;

create function pg_temp.account(p_role text, p_name text) returns uuid
language plpgsql as $$
declare
  person_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    person_id, 'authenticated', 'authenticated', pg_temp.address(person_id),
    '', now(), '{"bluedeck_admin": false}'::jsonb,
    jsonb_build_object('full_name', p_name), now(), now()
  );
  insert into public.marketplace_entitlements (
    user_id, account_role, entitlement_source, posting_status
  )
  values (person_id, p_role, 'self_service', 'enabled')
  on conflict (user_id) do update
  set account_role = excluded.account_role;
  perform public.bluedeck_open_account(person_id);
  update public.profiles set role = p_role where id = person_id;
  return person_id;
end;
$$;

create function pg_temp.profile_of(p_person uuid) returns uuid
language sql as $$
  select id from public.crew_profiles where user_id = p_person;
$$;

create function pg_temp.crew_id_of(p_person uuid) returns text
language sql as $$
  select public_crew_id from public.crew_profiles where user_id = p_person;
$$;

create function pg_temp.yacht(p_owner uuid, p_name text) returns uuid
language sql as $$
  insert into public.yachts (name, owner_id)
  values (p_name, p_owner)
  returning id;
$$;

create function pg_temp.post(
  p_owner uuid,
  p_status text default 'published',
  p_text text default 'A role that exists only inside this transaction, to check who can reach whom.'
)
returns uuid
language sql as $$
  insert into public.job_posts (
    created_by, updated_by, title, position, department, employment_type,
    location, start_date, yacht_type, yacht_length, yacht_length_unit,
    description, salary_min, salary_currency, salary_period, status,
    candidate_type
  )
  values (
    p_owner, p_owner, 'Deckhand', 'Deckhand', 'Deck', 'permanent',
    'Antibes, France', current_date + 30, 'motor_yacht', 40, 'm',
    p_text, 3000, 'EUR', 'month', p_status, 'any'
  )
  returning id;
$$;

create function pg_temp.apply(p_person uuid, p_post uuid) returns uuid
language sql as $$
  select id
  from public.bluedeck_submit_job_application_v2(p_post, p_person, 'Hello', false);
$$;

create function pg_temp.invite(
  p_captain uuid, p_yacht uuid, p_crew_id text, p_email text default ''
)
returns uuid
language plpgsql as $$
declare
  code uuid := gen_random_uuid();
begin
  perform public.bluedeck_issue_crew_invitation(
    p_captain, p_yacht, p_crew_id, p_email, 'Deckhand', 'Deck', code::text,
    'https://www.bluedeck.app/invitations/' || code
  );
  return code;
end;
$$;

create function pg_temp.board(p_yacht uuid, p_person uuid) returns uuid
language sql as $$
  insert into public.yacht_crew_memberships (
    yacht_id, crew_profile_id, position, department, status
  )
  values (p_yacht, pg_temp.profile_of(p_person), 'Deckhand', 'Deck', 'active')
  returning id;
$$;

-- What a member hears when sending a text: the reason, or 'sent'.
create function pg_temp.say(
  p_person uuid, p_conversation uuid, p_text text, p_key uuid default null
)
returns text
language sql as $$
  select coalesce(answer ->> 'reason', 'sent')
  from public.bluedeck_send_message(
    p_person, p_conversation, p_text, coalesce(p_key, gen_random_uuid())
  ) as answer;
$$;

create function pg_temp.status_of(p_application uuid) returns text
language sql as $$
  select status from public.job_applications where id = p_application;
$$;

create function pg_temp.on_board(p_yacht uuid, p_person uuid) returns text
language sql as $$
  select status from public.yacht_crew_memberships
  where yacht_id = p_yacht and crew_profile_id = pg_temp.profile_of(p_person);
$$;

-- The entries of a member as 'kind' or 'kind:fact', newest first.
create function pg_temp.told(p_person uuid, p_fact text default null)
returns text[]
language sql as $$
  select coalesce(array_agg(
    entry.kind || coalesce(':' || (entry.facts ->> p_fact), '')
    order by entry.id desc
  ), '{}')
  from private.bluedeck_notifications as entry
  where entry.user_id = p_person;
$$;

create function pg_temp.link_to(p_person uuid, p_kind text) returns text
language sql as $$
  select entry.link
  from private.bluedeck_notifications as entry
  where entry.user_id = p_person and entry.kind = p_kind;
$$;

create function pg_temp.start_over() returns void
language sql as $$
  delete from private.bluedeck_notifications;
  delete from private.bluedeck_deliveries;
$$;

-- A signed-in browser that wants to be told.
create function pg_temp.device(p_person uuid, p_name text) returns uuid
language plpgsql as $$
declare
  session_id uuid := gen_random_uuid();
begin
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (session_id, p_person, now(), now());
  perform pg_temp.expect(
    public.bluedeck_register_push_device(
      p_person, session_id, 'https://push.example.invalid/' || p_name,
      '{"p256dh": "key", "auth": "secret"}'::jsonb, 'tr'
    ),
    'A device was not registered: ' || p_name
  );
  return session_id;
end;
$$;

-- Moves a published post back in time: it ends within the given hours.
create function pg_temp.ends_between(p_post uuid, p_from integer, p_to integer)
returns void
language plpgsql as $$
begin
  set local session_replication_role = replica;
  update public.job_posts as job
  set created_at = moment.published, published_at = moment.published,
      extended_at = null, closes_at = moment.ends
  from (
    select published, (
      (published at time zone 'UTC') + interval '1 month'
    ) at time zone 'UTC' as ends
    from generate_series(
      now() - interval '40 days', now() - interval '20 days', interval '1 hour'
    ) as published
  ) as moment
  where job.id = p_post
    and moment.ends > now() + make_interval(hours => p_from)
    and moment.ends < now() + make_interval(hours => p_to);
  set local session_replication_role = origin;
end;
$$;

-- Everything that waits is due now.
create function pg_temp.hurry() returns void
language sql as $$
  update private.bluedeck_deliveries set due_at = now() - interval '1 second'
  where due_at > now();
$$;

do $rights$
declare
  callable text;
  hidden text;
begin
  foreach callable in array array[
    'public.bluedeck_end_yacht_membership(uuid,uuid)',
    'public.bluedeck_list_notifications(uuid,bigint,integer)',
    'public.bluedeck_unread_overview(uuid)',
    'public.bluedeck_mark_notifications_read(uuid,text,bigint)',
    'public.bluedeck_read_notification_settings(uuid,uuid)',
    'public.bluedeck_save_notification_settings(uuid,text,text[],boolean)',
    'public.bluedeck_read_delivery_keys()',
    'public.bluedeck_save_push_keys(text,text)',
    'public.bluedeck_save_mail_key(uuid,text)',
    'public.bluedeck_register_push_device(uuid,uuid,text,jsonb,text)',
    'public.bluedeck_forget_push_device(uuid,uuid)',
    'public.bluedeck_save_job_alert(uuid,text)',
    'public.bluedeck_delete_job_alert(uuid,uuid)',
    'public.bluedeck_unmatched_job_posts()',
    'public.bluedeck_note_job_matches(uuid,uuid[])',
    'public.bluedeck_take_deliveries(integer)',
    'public.bluedeck_finish_deliveries(bigint[],uuid[])',
    'public.bluedeck_is_wake_key(text)',
    'public.bluedeck_export_account(uuid)'
  ]
  loop
    perform pg_temp.expect(
      has_function_privilege('service_role', callable, 'execute')
        and not has_function_privilege('authenticated', callable, 'execute')
        and not has_function_privilege('anon', callable, 'execute'),
      callable || ' has the wrong callers.'
    );
  end loop;

  for callable in
    select procedure.oid::regprocedure::text
    from pg_proc as procedure
    where procedure.pronamespace = 'private'::regnamespace
      and (
        procedure.proname like 'bluedeck\_note\_%'
        or procedure.proname in (
          'bluedeck_notification_topic', 'bluedeck_send_out',
          'bluedeck_notify', 'bluedeck_forget_notifications',
          'bluedeck_forget_blocked_person', 'bluedeck_forget_expiry_reminder',
          'bluedeck_close_yacht_membership', 'bluedeck_purge_notifications',
          'bluedeck_wake_deliveries', 'bluedeck_run_retention_database_phase'
        )
      )
  loop
    perform pg_temp.expect(
      not has_function_privilege('service_role', callable, 'execute')
        and not has_function_privilege('authenticated', callable, 'execute')
        and not has_function_privilege('anon', callable, 'execute'),
      callable || ' can be called directly.'
    );
  end loop;

  foreach hidden in array array[
    'private.bluedeck_notification_settings', 'private.bluedeck_push_devices',
    'private.bluedeck_delivery_keys', 'private.bluedeck_notifications',
    'private.bluedeck_deliveries', 'private.bluedeck_job_alerts',
    'private.bluedeck_unmatched_job_posts'
  ]
  loop
    perform pg_temp.expect(
      (select relrowsecurity from pg_class where oid = hidden::regclass)
        and not has_table_privilege('service_role', hidden, 'select')
        and not has_table_privilege('authenticated', hidden, 'select')
        and not has_table_privilege('anon', hidden, 'select'),
      hidden || ' can be read.'
    );
  end loop;
end;
$rights$;

-- A captain who hires, two crew, another captain, an administrator.
do $people$
declare
  admin uuid := pg_temp.keep('admin', pg_temp.account('captain', 'Ada Admin'));
begin
  perform pg_temp.keep('captain', pg_temp.account('captain', 'Kay Captain'));
  perform pg_temp.keep('crew', pg_temp.account('crew', 'Cleo Crew'));
  perform pg_temp.keep('partner', pg_temp.account('crew', 'Pat Partner'));
  perform pg_temp.keep('stranger', pg_temp.account('captain', 'Sam Stranger'));
  update auth.users
  set raw_app_meta_data = '{"bluedeck_admin": true}'::jsonb
  where id = admin;
  perform pg_temp.keep('yacht', pg_temp.yacht(pg_temp.kept('captain'), 'M/Y Notes'));
end;
$people$;

do $applications$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  post uuid := pg_temp.keep('post', pg_temp.post(captain));
  application uuid;
  team uuid;
begin
  perform pg_temp.start_over();
  application := pg_temp.apply(crew, post);
  perform pg_temp.expect(
    pg_temp.told(captain, 'name') = array['application_received:Cleo Crew']
      and pg_temp.told(captain, 'title') = array['application_received:Deckhand']
      and pg_temp.link_to(captain, 'application_received') =
        format('/hiring/jobs/%s/applications/%s', post, application)
      and pg_temp.told(crew) = '{}',
    'The employer does not hear about an application.'
  );

  -- Taking it up is no news; a decision is, and a later one replaces it.
  update public.job_applications
  set status = 'reviewing', updated_by = captain where id = application;
  perform pg_temp.expect(
    pg_temp.told(crew) = '{}', 'Looking at an application is no news.'
  );
  update public.job_applications
  set status = 'shortlisted', updated_by = captain where id = application;
  update public.job_applications
  set status = 'rejected', updated_by = captain where id = application;
  perform pg_temp.expect(
    pg_temp.told(crew, 'status') = array['application_decided:rejected']
      and pg_temp.link_to(crew, 'application_decided') = '/portal/applications',
    'The applicant does not hear the last decision.'
  );

  update public.job_applications
  set status = 'reviewing', updated_by = captain where id = application;
  perform pg_temp.expect(
    pg_temp.told(crew) = '{}',
    'A decision the employer took back is still announced.'
  );
  update public.job_applications
  set status = 'rejected', updated_by = captain where id = application;

  -- Withdrawn: neither side needs an entry any more.
  perform public.bluedeck_withdraw_job_application(
    application, crew,
    (select sent.version from public.job_applications as sent where sent.id = application)
  );
  perform pg_temp.expect(
    pg_temp.told(captain) = '{}' and pg_temp.told(crew) = '{}',
    'A withdrawn application is still announced.'
  );

  -- An application of two: the partner hears of it, and of the decision.
  team := public.bluedeck_invite_team_couple(crew, pg_temp.crew_id_of(partner));
  perform pg_temp.keep('team', team);
  perform pg_temp.expect(
    pg_temp.told(partner, 'name') = array['team_invited:Cleo Crew'],
    'The partner does not hear about the invitation.'
  );
  perform public.bluedeck_respond_team_couple(partner, team, 1);
  perform pg_temp.expect(
    pg_temp.told(partner) = '{}'
      and pg_temp.told(crew, 'name') = array['team_accepted:Pat Partner'],
    'Nobody hears that the invitation was accepted.'
  );
  select sent.id into application
  from public.bluedeck_submit_job_application_v2(post, crew, 'Hello', true) as sent;
  perform pg_temp.expect(
    pg_temp.told(partner, 'name') = array['application_shared:Cleo Crew']
      and pg_temp.told(captain) = array['application_received'],
    'The partner does not hear about the application for both.'
  );
  update public.job_applications
  set status = 'hired', updated_by = captain where id = application;
  perform pg_temp.expect(
    pg_temp.told(partner, 'status') @> array['application_decided:hired']
      and pg_temp.told(crew, 'status') @> array['application_decided:hired'],
    'Not both hear that they were hired.'
  );
end;
$applications$;

do $job_posts$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  stranger uuid := pg_temp.kept('stranger');
  post uuid := pg_temp.post(captain);
  second_post uuid := pg_temp.post(captain);
  third_post uuid := pg_temp.post(captain);
  report uuid;
begin
  perform pg_temp.apply(stranger, post);
  perform pg_temp.start_over();
  update public.job_posts
  set status = 'closed', closure_reason = 'filled', updated_by = captain
  where id = post;
  perform pg_temp.expect(
    pg_temp.told(stranger) = array['application_closed']
      and pg_temp.told(captain) = '{}',
    'Somebody who waits for an answer does not hear that the post is closed.'
  );

  -- Three days before the end, once for each end.
  perform private.bluedeck_note_what_is_due();
  perform pg_temp.expect(
    not pg_temp.told(captain) @> array['job_ending'], 'The end is not near yet.'
  );
  perform pg_temp.ends_between(second_post, 30, 71);
  perform private.bluedeck_note_what_is_due();
  perform private.bluedeck_note_what_is_due();
  perform pg_temp.expect(
    pg_temp.told(captain) = array['job_ending']
      and pg_temp.link_to(captain, 'job_ending') = '/hiring/jobs/' || second_post,
    'The end of a post is not announced once.'
  );
  delete from private.bluedeck_deliveries;
  perform private.bluedeck_note_what_is_due();
  perform pg_temp.expect(
    pg_temp.told(captain) = array['job_ending'], 'The same end is announced again.'
  );

  perform public.bluedeck_extend_job_post(
    captain, second_post,
    (select post.version from public.job_posts as post where post.id = second_post)
  );
  perform pg_temp.expect(
    pg_temp.told(captain) = '{}',
    'A post that stays online longer still ends soon.'
  );

  perform pg_temp.ends_between(second_post, -30, 0);
  perform private.bluedeck_expire_due_job_posts();
  perform pg_temp.expect(
    pg_temp.told(captain) = array['job_ended'],
    'The employer does not hear that a post has ended.'
  );

  -- Taken off by BlueDeck.
  perform public.bluedeck_report_member(
    crew, 'job', third_post::text, null, 'spam', 'Not a real job'
  );
  select entry.id into report from private.bluedeck_reports as entry
  where entry.subject_id = third_post;
  perform pg_temp.start_over();
  perform public.bluedeck_decide_report(
    pg_temp.kept('admin'), report, 'content_removed', ''
  );
  perform pg_temp.expect(
    pg_temp.told(captain) = array['job_removed'],
    'The employer does not hear that a post was taken off.'
  );
end;
$job_posts$;

do $job_alerts$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  stranger uuid := pg_temp.kept('stranger');
  post uuid;
  draft uuid;
  older uuid;
  alert jsonb;
begin
  perform pg_temp.start_over();
  delete from private.bluedeck_unmatched_job_posts;
  post := pg_temp.post(captain);
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_unmatched_job_posts),
    'A post waits for searches that do not exist.'
  );

  alert := public.bluedeck_save_job_alert(crew, 'position=Deckhand');
  perform pg_temp.expect(
    (alert ->> 'ok')::boolean
      and public.bluedeck_save_job_alert(crew, 'position=Deckhand') = alert,
    'A search is saved twice.'
  );
  perform public.bluedeck_save_job_alert(stranger, '');
  perform public.bluedeck_save_job_alert(captain, '');
  for number in 1..9 loop
    perform public.bluedeck_save_job_alert(crew, 'q=' || number);
  end loop;
  perform pg_temp.expect(
    public.bluedeck_save_job_alert(crew, 'q=10') ->> 'reason' = 'too_many',
    'A member saves searches without an end.'
  );

  draft := pg_temp.post(captain, 'draft');
  post := pg_temp.post(captain);
  perform pg_temp.expect(
    public.bluedeck_unmatched_job_posts() =
      '{"jobPostIds": [], "searches": []}',
    'A post is compared before every clock agrees that it is online.'
  );
  update private.bluedeck_unmatched_job_posts
  set created_at = now() - interval '6 seconds';
  perform pg_temp.expect(
    public.bluedeck_unmatched_job_posts() -> 'jobPostIds' = jsonb_build_array(post)
      and jsonb_array_length(public.bluedeck_unmatched_job_posts() -> 'searches') = 11
      and (
        select jsonb_array_length(wanted -> 'userIds')
        from jsonb_array_elements(
          public.bluedeck_unmatched_job_posts() -> 'searches'
        ) as wanted
        where wanted ->> 'search' = ''
      ) = 2,
    'A new post is not compared with the searches.'
  );
  update public.job_posts set status = 'published', updated_by = captain
  where id = draft;
  perform pg_temp.expect(
    exists (
      select 1 from private.bluedeck_unmatched_job_posts where job_post_id = draft
    ),
    'A draft that goes online is forgotten.'
  );

  -- Many at once: the newest come first, five in a round.
  for number in 1..5 loop
    older := pg_temp.post(captain);
    update private.bluedeck_unmatched_job_posts
    set created_at = now() - interval '1 hour' * number
    where job_post_id = older;
  end loop;
  perform pg_temp.expect(
    public.bluedeck_unmatched_job_posts() -> 'jobPostIds' = (
      select jsonb_agg(waiting.job_post_id order by waiting.created_at desc)
      from (
        select unmatched.*
        from private.bluedeck_unmatched_job_posts as unmatched
        where unmatched.created_at < now() - interval '5 seconds'
        order by unmatched.created_at desc
        limit 5
      ) as waiting
    )
      and public.bluedeck_unmatched_job_posts() #>> '{jobPostIds,0}' = post::text,
    'The newest posts are not compared first.'
  );

  -- Never the employer, nobody twice, and nobody who already applied.
  perform pg_temp.expect(
    public.bluedeck_note_job_matches(post, array[crew, crew, stranger, captain]) = 2
      and pg_temp.told(crew) = array['job_match']
      and pg_temp.link_to(crew, 'job_match') = '/jobs/' || post
      and pg_temp.told(captain) = '{}'
      and public.bluedeck_note_job_matches(post, array[crew]) = 0,
    'The wrong people hear about a new post.'
  );
  perform pg_temp.apply(crew, draft);
  perform pg_temp.expect(
    public.bluedeck_note_job_matches(draft, array[crew]) = 0,
    'Somebody hears about a post they already applied for.'
  );
  update public.job_posts
  set status = 'closed', closure_reason = 'filled', updated_by = captain
  where id = post;
  perform pg_temp.expect(
    not pg_temp.told(crew) @> array['job_match'],
    'A closed post is still recommended.'
  );

  -- An employer the member blocked is never recommended.
  post := pg_temp.post(captain);
  perform public.bluedeck_block_member(partner, 'job', post::text, null);
  perform pg_temp.expect(
    public.bluedeck_note_job_matches(post, array[partner]) = 0,
    'A post of a blocked employer is recommended.'
  );

  perform public.bluedeck_delete_job_alert(captain, (alert ->> 'id')::uuid);
  perform pg_temp.expect(
    exists (
      select 1 from private.bluedeck_job_alerts
      where id = (alert ->> 'id')::uuid
    ),
    'A search was deleted by somebody else.'
  );
  perform public.bluedeck_delete_job_alert(crew, (alert ->> 'id')::uuid);
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_job_alerts
      where id = (alert ->> 'id')::uuid
    ),
    'A search cannot be deleted.'
  );
end;
$job_alerts$;

do $invitations$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  yacht uuid := pg_temp.kept('yacht');
  code uuid;
  person uuid := gen_random_uuid();
  membership uuid;
begin
  perform pg_temp.start_over();
  code := pg_temp.invite(captain, yacht, pg_temp.crew_id_of(crew));
  perform pg_temp.expect(
    pg_temp.told(crew, 'yacht') = array['crew_invited:M/Y Notes']
      and pg_temp.told(crew, 'name') = array['crew_invited:Kay Captain']
      and pg_temp.link_to(crew, 'crew_invited') = '/invitations/' || code,
    'The invited person does not hear about it.'
  );
  perform public.bluedeck_accept_crew_invitation(code::text, crew);
  perform pg_temp.expect(
    pg_temp.told(crew) = '{}'
      and pg_temp.told(captain, 'answer') = array['invitation_answered:accepted']
      and pg_temp.told(captain, 'name') = array['invitation_answered:Cleo Crew']
      and pg_temp.link_to(captain, 'invitation_answered') =
        format('/yachts/%s/crew', yacht),
    'The captain does not hear the answer.'
  );

  -- To an address nobody has on BlueDeck yet: only an e-mail can reach it.
  perform pg_temp.invite(captain, yacht, '', pg_temp.address(person));
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_deliveries where user_id is null),
    'An e-mail waits although nothing can send it.'
  );
  update public.crew_invitations
  set status = 'revoked', revoked_by = captain
  where invited_email = pg_temp.address(person);
  set local session_replication_role = replica;
  update public.crew_invitations set created_at = now() - interval '2 days'
  where invited_email = pg_temp.address(person);
  set local session_replication_role = origin;
  perform public.bluedeck_save_mail_key(
    pg_temp.kept('admin'), 'key-of-the-mail-service'
  );
  perform pg_temp.invite(captain, yacht, '', pg_temp.address(person));
  perform pg_temp.expect(
    (select count(*) = 1 from private.bluedeck_deliveries where user_id is null),
    'An invitation to a new address does not go out by e-mail.'
  );
  -- Taken back and written again: the link that works goes out.
  update public.crew_invitations
  set status = 'revoked', revoked_by = captain
  where invited_email = pg_temp.address(person) and status = 'pending';
  perform public.bluedeck_take_deliveries(10);
  update public.yachts set name = 'M/Y ' || repeat('Notes ', 19)
  where id = yacht;
  code := pg_temp.invite(captain, yacht, '', upper(pg_temp.address(person)));
  -- Another yacht invites the same address on the same day.
  perform pg_temp.invite(
    pg_temp.kept('stranger'),
    pg_temp.yacht(pg_temp.kept('stranger'), 'S/Y Second'),
    '', pg_temp.address(person)
  );
  perform pg_temp.expect(
    (select count(*) = 1 from private.bluedeck_deliveries where user_id is null)
      and (
        select taken #>> '{0,email}' = pg_temp.address(person)
          and taken #>> '{0,invitation,link}' = '/invitations/' || code
          and taken #>> '{0,invitation,yacht}' like 'M/Y Notes Notes%'
          and char_length(taken #>> '{0,invitation,yacht}') <= 120
          and taken #>> '{0,invitation,name}' = 'Kay Captain'
        from public.bluedeck_take_deliveries(10) as taken
      ),
    'The e-mail to an invited address is wrong, or goes out twice.'
  );
  -- Nobody is written to without an end by taking invitations back.
  for number in 1..3 loop
    update public.crew_invitations
    set status = 'revoked', revoked_by = captain
    where lower(invited_email) = pg_temp.address(person)
      and yacht_id = yacht and status = 'pending';
    code := pg_temp.invite(captain, yacht, '', pg_temp.address(person));
  end loop;
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_deliveries as waiting
      where waiting.user_id is null and waiting.attempts = 0
    ),
    'A captain writes to a stranger as often as they like.'
  );
  update public.yachts set name = 'M/Y Notes' where id = yacht;
  -- They create an account and find the invitations there.
  perform pg_temp.start_over();
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    person, 'authenticated', 'authenticated', pg_temp.address(person), '',
    now(), '{}', '{"full_name": "Nia New"}', now(), now()
  );
  perform pg_temp.expect(
    pg_temp.told(person) = array['crew_invited', 'crew_invited'],
    'A new member does not find the invitations.'
  );
  update public.crew_invitations
  set status = 'revoked', revoked_by = invited_by
  where lower(invited_email) = pg_temp.address(person) and status = 'pending';
  perform pg_temp.expect(
    pg_temp.told(person) = '{}' and pg_temp.told(captain) = '{}',
    'A withdrawn invitation is still announced.'
  );

  -- A place on board that ends.
  select place.id into membership
  from public.yacht_crew_memberships as place
  where place.yacht_id = yacht
    and place.crew_profile_id = pg_temp.profile_of(crew);
  perform pg_temp.expect(
    (public.bluedeck_end_yacht_membership(crew, membership) ->> 'ok')::boolean
      and pg_temp.told(captain, 'name') = array['crew_left:Cleo Crew']
      and pg_temp.told(crew) = '{}',
    'The captain does not hear that somebody left.'
  );
  perform pg_temp.expect(
    (public.bluedeck_end_yacht_membership(captain, membership) ->> 'ok')::boolean is not true
      and pg_temp.told(crew) = '{}',
    'A place that is over ends again.'
  );
  delete from public.yacht_crew_memberships where id = membership;
  membership := pg_temp.board(yacht, crew);
  perform public.bluedeck_end_yacht_membership(captain, membership);
  perform pg_temp.expect(
    pg_temp.told(crew, 'yacht') = array['crew_removed:M/Y Notes'],
    'Somebody does not hear that their place has ended.'
  );
  delete from public.yacht_crew_memberships where id = membership;
  perform public.bluedeck_save_mail_key(pg_temp.kept('admin'), null);
end;
$invitations$;

-- Whoever is blocked is not told: no answer to the invitation, no decision.
do $blocks$
declare
  captain uuid := pg_temp.keep('blocked_captain', pg_temp.account('captain', 'Bo Captain'));
  crew uuid := pg_temp.account('crew', 'Una Crew');
  applicant uuid := pg_temp.account('crew', 'Vic Crew');
  code uuid;
  application uuid;
begin
  code := pg_temp.invite(
    captain, pg_temp.yacht(captain, 'M/Y Blocked'), pg_temp.crew_id_of(crew)
  );
  application := pg_temp.apply(applicant, pg_temp.post(captain));
  perform pg_temp.start_over();
  perform public.bluedeck_block_member(crew, 'invitation', code::text, null);
  perform public.bluedeck_block_member(
    captain, 'application', application::text, null
  );
  perform pg_temp.expect(
    (
      select invitation.status = 'declined'
      from public.crew_invitations as invitation
      where invitation.token = code::text
    )
      and pg_temp.status_of(application) = 'rejected'
      and pg_temp.told(captain) = '{}'
      and pg_temp.told(applicant) = '{}',
    'Somebody is told that they were blocked.'
  );
end;
$blocks$;

do $checklists$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  yacht uuid := pg_temp.kept('yacht');
  list uuid;
  own_list uuid;
begin
  perform pg_temp.board(yacht, crew);
  perform pg_temp.start_over();
  insert into public.yacht_checklists (
    yacht_id, title, department, assigned_to, status, due_date
  )
  values (
    yacht, 'Safety round', 'Deck', pg_temp.profile_of(crew), 'open', current_date
  )
  returning id into list;
  insert into public.yacht_checklist_items (
    checklist_id, task_text, completed, completed_at, completed_by
  )
  values (list, 'Check the rafts', true, now(), crew::text);
  perform pg_temp.expect(
    pg_temp.told(crew, 'title') = array['checklist_assigned:Safety round']
      and pg_temp.link_to(crew, 'checklist_assigned') = '/crew/tasks/' || list
      and pg_temp.told(captain) = '{}',
    'The crew does not hear about a new checklist.'
  );
  update public.yacht_checklists
  set status = 'completed', completed_at = now()
  where id = list;
  perform pg_temp.expect(
    pg_temp.told(crew) = '{}'
      and pg_temp.told(captain, 'name') = array['checklist_done:Cleo Crew']
      and pg_temp.link_to(captain, 'checklist_done') =
        format('/yachts/%s/checklists/%s', yacht, list),
    'The captain does not hear that a checklist is done.'
  );
  update public.yacht_checklists
  set status = 'open', completed_at = null
  where id = list;
  perform pg_temp.expect(
    pg_temp.told(captain) = '{}'
      and pg_temp.told(crew) = array['checklist_returned'],
    'The crew does not hear that a checklist came back.'
  );
  update public.yacht_checklists
  set assigned_to = pg_temp.profile_of(captain) where id = list;
  perform pg_temp.expect(
    pg_temp.told(crew) = '{}' and pg_temp.told(captain) = '{}',
    'A checklist somebody no longer has is still announced.'
  );
  update public.yacht_checklists
  set assigned_to = pg_temp.profile_of(crew) where id = list;
  perform pg_temp.expect(
    pg_temp.told(crew) = array['checklist_assigned'],
    'Whoever takes over a checklist does not hear about it.'
  );

  -- What the captain gave out today has its own entry; an older one that is
  -- due today is part of the morning, at eight o'clock where the yacht is.
  update public.yacht_checklists
  set due_date = '2027-03-05', recurrence_time_zone = 'America/New_York'
  where id = list;
  set local session_replication_role = replica;
  update public.yacht_checklists set created_at = '2027-03-05 05:30+00'
  where id = list;
  set local session_replication_role = origin;
  perform pg_temp.expect(
    private.bluedeck_note_checklists_of_today('2027-03-05 14:10+00') = 0,
    'A checklist of today is announced twice.'
  );
  set local session_replication_role = replica;
  update public.yacht_checklists set created_at = '2027-03-05 04:30+00'
  where id = list;
  set local session_replication_role = origin;
  perform pg_temp.expect(
    private.bluedeck_note_checklists_of_today('2027-03-04 14:10+00') = 0
      and private.bluedeck_note_checklists_of_today('2027-03-05 05:10+00') = 0
      and private.bluedeck_note_checklists_of_today('2027-03-05 12:10+00') = 0
      and pg_temp.told(crew) = array['checklist_assigned'],
    'Somebody is told of the day while it is still night on board.'
  );
  perform pg_temp.expect(
    private.bluedeck_note_checklists_of_today('2027-03-05 13:10+00') = 1
      and pg_temp.told(crew, 'count') @> array['checklists_due:1']
      and pg_temp.link_to(crew, 'checklists_due') = '/crew/tasks',
    'Nobody hears what has to be done today.'
  );
  update private.bluedeck_notifications
  set created_at = '2027-03-05 13:10+00' where kind = 'checklists_due';
  perform pg_temp.expect(
    private.bluedeck_note_checklists_of_today('2027-03-05 14:10+00') = 0
      and private.bluedeck_note_checklists_of_today('2027-03-06 04:10+00') = 0
      and private.bluedeck_note_checklists_of_today('2027-03-06 13:10+00') = 0,
    'Somebody is told of the same day again.'
  );
  delete from public.yacht_checklists where id = list;
  perform pg_temp.expect(
    not pg_temp.told(crew) @> array['checklist_assigned'],
    'A deleted checklist is still announced.'
  );

  -- A captain can write a checklist for anybody, but not reach anybody.
  insert into public.yacht_checklists (
    yacht_id, title, department, assigned_to, status
  )
  values (
    yacht, 'You cannot block me', 'Deck',
    pg_temp.profile_of(pg_temp.kept('partner')), 'open'
  )
  returning id into list;
  perform pg_temp.expect(
    pg_temp.told(pg_temp.kept('partner')) = '{}',
    'Somebody who is not on board hears of a checklist.'
  );
  delete from public.yacht_checklists where id = list;
end;
$checklists$;

do $documents$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  yacht uuid := pg_temp.kept('yacht');
  certificate uuid;
  paper uuid;
begin
  perform pg_temp.start_over();
  insert into public.crew_documents (
    crew_profile_id, document_type, expiry_date, no_expiry
  )
  values
    (pg_temp.profile_of(crew), 'ENG1', current_date + 31, false),
    (pg_temp.profile_of(crew), 'STCW', current_date + 5, true);
  select document.id into certificate from public.crew_documents as document
  where document.crew_profile_id = pg_temp.profile_of(crew)
    and document.document_type = 'ENG1';
  insert into public.yacht_documents (
    yacht_id, title, category, file_url, expiry_date
  )
  values (yacht, 'Insurance', 'Insurance', yacht || '/a.pdf', current_date + 7)
  returning id into paper;

  perform private.bluedeck_note_what_is_due();
  perform pg_temp.expect(
    pg_temp.told(crew) = '{}'
      and pg_temp.told(captain, 'stage') = array['document_expiring:week']
      and pg_temp.told(captain, 'document') = array['document_expiring:Insurance']
      and pg_temp.link_to(captain, 'document_expiring') =
        format('/yachts/%s/documents', yacht),
    'The wrong documents are announced.'
  );
  -- Thirty days, seven days, the day itself; nothing in between.
  perform private.bluedeck_note_what_is_due(current_date + 1);
  perform pg_temp.expect(
    pg_temp.told(crew, 'stage') = array['document_expiring:month'],
    'A certificate is not announced a month before.'
  );
  update private.bluedeck_notifications set read_at = now();
  perform private.bluedeck_note_what_is_due(current_date + 2);
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_notifications where read_at is null
    ),
    'The same reminder comes every day.'
  );
  perform private.bluedeck_note_what_is_due(current_date + 24);
  perform pg_temp.expect(
    pg_temp.told(crew, 'stage') = array['document_expiring:week'],
    'A certificate is not announced a week before.'
  );
  perform private.bluedeck_note_what_is_due(current_date + 32);
  perform pg_temp.expect(
    pg_temp.told(crew, 'stage') = array['document_expiring:day'],
    'A day without this job is not made up for.'
  );
  update public.crew_documents set expiry_date = current_date + 400
  where id = certificate;
  delete from public.yacht_documents where id = paper;
  perform pg_temp.expect(
    pg_temp.told(crew) = '{}' and pg_temp.told(captain) = '{}',
    'A renewed or deleted document is still announced.'
  );
end;
$documents$;

do $administrator$
declare
  crew uuid := pg_temp.kept('crew');
  captain uuid := pg_temp.kept('captain');
  admin uuid := pg_temp.kept('admin');
  report uuid;
begin
  perform pg_temp.start_over();
  delete from private.bluedeck_reports;
  insert into public.contact_messages (name, email, topic, message, language)
  values ('Vic Visitor', 'visitor@example.invalid', 'account', 'Hello', 'en');
  perform public.bluedeck_report_member(
    captain, 'crew', pg_temp.crew_id_of(crew), null, 'false_information', ''
  );
  perform public.bluedeck_report_member(
    captain, 'crew', pg_temp.crew_id_of(crew), null, 'other', 'More'
  );
  perform pg_temp.expect(
    pg_temp.told(admin) = array['report_received', 'support_message']
      and pg_temp.link_to(admin, 'report_received') = '/admin/reports'
      and pg_temp.link_to(admin, 'support_message') = '/admin/contact-messages',
    'The administrator does not hear what waits.'
  );
  select max(entry.id::text)::uuid into report
  from private.bluedeck_reports as entry where entry.reason = 'false_information';
  perform public.bluedeck_decide_report(admin, report, 'content_removed', '');
  perform pg_temp.expect(
    pg_temp.told(crew) = array['profile_hidden'],
    'A member does not hear that the profile was hidden.'
  );
  delete from private.bluedeck_hidden_profiles
  where crew_profile_id = pg_temp.profile_of(crew);
  perform pg_temp.expect(
    pg_temp.told(crew) = '{}', 'A profile that is back is still announced.'
  );
end;
$administrator$;

do $devices$
declare
  crew uuid := pg_temp.kept('crew');
  captain uuid := pg_temp.kept('captain');
  phone uuid;
  laptop uuid;
  other uuid;
begin
  perform pg_temp.expect(
    not public.bluedeck_register_push_device(
      crew, gen_random_uuid(), 'https://push.example.invalid/none',
      '{}'::jsonb, 'en'
    ),
    'A session that is over registers a device.'
  );
  phone := pg_temp.device(crew, 'phone');
  perform pg_temp.expect(
    not public.bluedeck_register_push_device(
      captain, phone, 'https://push.example.invalid/phone', '{}'::jsonb, 'en'
    ),
    'A member registers the session of somebody else.'
  );
  laptop := pg_temp.device(crew, 'laptop');
  -- The browser gets a new address: the old one goes.
  perform public.bluedeck_register_push_device(
    crew, laptop, 'https://push.example.invalid/laptop-2',
    '{"p256dh": "b", "auth": "c"}'::jsonb, 'en'
  );
  perform pg_temp.expect(
    (
      select array_agg(device.address order by device.address) = array[
        'https://push.example.invalid/laptop-2',
        'https://push.example.invalid/phone'
      ]
      from private.bluedeck_push_devices as device where device.user_id = crew
    )
      and (
        public.bluedeck_read_notification_settings(crew, laptop)
          ->> 'onThisDevice'
      )::boolean
      and not (
        public.bluedeck_read_notification_settings(crew, gen_random_uuid())
          ->> 'onThisDevice'
      )::boolean,
    'A browser is registered twice.'
  );
  -- Somebody else signs in with the same browser.
  other := pg_temp.device(captain, 'phone');
  perform pg_temp.expect(
    (
      select device.user_id = captain
      from private.bluedeck_push_devices as device
      where device.address = 'https://push.example.invalid/phone'
    ),
    'A browser still belongs to whoever used it before.'
  );
  delete from auth.sessions where id = other;
  perform pg_temp.expect(
    not exists (
      select 1 from private.bluedeck_push_devices where user_id = captain
    ),
    'Signing out does not end the messages on that device.'
  );
  perform public.bluedeck_forget_push_device(captain, laptop);
  perform pg_temp.expect(
    exists (select 1 from private.bluedeck_push_devices where session_id = laptop),
    'A device was removed by somebody else.'
  );
  perform public.bluedeck_forget_push_device(crew, laptop);
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_push_devices where user_id = crew),
    'A device cannot be removed.'
  );
  for number in 1..12 loop
    perform pg_temp.device(crew, 'many-' || number);
    update private.bluedeck_push_devices as device
    set last_seen_at = now() - interval '1 hour' * (20 - number)
    where device.address = 'https://push.example.invalid/many-' || number;
  end loop;
  perform pg_temp.expect(
    (
      select count(*) = 10 and bool_or(device.address like '%/many-12')
        and not bool_or(device.address like '%/many-1')
      from private.bluedeck_push_devices as device where device.user_id = crew
    ),
    'Not the ten devices used last are kept.'
  );
  delete from private.bluedeck_push_devices;
end;
$devices$;

do $delivery$
declare
  captain uuid := pg_temp.kept('captain');
  crew uuid := pg_temp.kept('crew');
  partner uuid := pg_temp.kept('partner');
  yacht uuid := pg_temp.kept('yacht');
  phone uuid;
  device uuid;
  conversation uuid;
  taken jsonb;
begin
  perform pg_temp.start_over();
  phone := pg_temp.device(crew, 'phone');
  select registered.id into device
  from private.bluedeck_push_devices as registered
  where registered.session_id = phone;

  -- What happens with a topic switched off is in the list, nothing more.
  perform public.bluedeck_save_notification_settings(
    crew, 'tr', array['yacht'], null
  );
  perform private.bluedeck_notify(
    crew, 'crew_removed', 'one', '/crew/tasks', '{"yacht": "M/Y One"}'
  );
  perform pg_temp.expect(
    pg_temp.told(crew) = array['crew_removed']
      and public.bluedeck_take_deliveries(10) = '[]',
    'A topic that is switched off still rings.'
  );
  -- What BlueDeck decided about a member always goes out.
  perform private.bluedeck_notify(
    crew, 'profile_hidden', 'two', '/dashboard', '{}'
  );
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    jsonb_array_length(taken) = 1
      and taken #>> '{0,notification,kind}' = 'profile_hidden'
      and taken #>> '{0,notification,link}' = '/dashboard'
      and (taken #>> '{0,device,id}')::uuid = device
      and taken #>> '{0,device,address}' = 'https://push.example.invalid/phone'
      and taken #>> '{0,device,secrets,auth}' = 'secret'
      and taken #>> '{0,language}' = 'tr'
      and (taken #>> '{0,unread}')::integer = 2
      and taken #> '{0,email}' = 'null'
      and taken #> '{0,conversation}' = 'null',
    'A device does not get what it needs: ' || taken::text
  );
  -- Handed over once; what does not arrive comes again, later each time.
  perform pg_temp.expect(
    public.bluedeck_take_deliveries(10) = '[]', 'The same goes out twice.'
  );
  perform pg_temp.expect(
    (
      select waiting.attempts = 1
        and waiting.due_at = statement_timestamp() + interval '2 minutes'
      from private.bluedeck_deliveries as waiting
    ),
    'What did not arrive does not come again after two minutes.'
  );
  for attempt in 2..5 loop
    perform pg_temp.hurry();
    perform pg_temp.expect(
      jsonb_array_length(public.bluedeck_take_deliveries(10)) = 1,
      'What did not arrive does not come again.'
    );
  end loop;
  perform pg_temp.expect(
    (
      select waiting.due_at = statement_timestamp() + interval '512 minutes'
      from private.bluedeck_deliveries as waiting
    ),
    'The pauses do not grow.'
  );
  perform pg_temp.hurry();
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    taken = '[]' and not exists (select 1 from private.bluedeck_deliveries),
    'What cannot be delivered is tried without an end.'
  );

  -- Read on another device first: nothing rings any more.
  perform public.bluedeck_save_notification_settings(crew, null, '{}', null);
  perform private.bluedeck_notify(
    crew, 'crew_removed', 'three', '/crew/tasks', '{"yacht": "M/Y One"}'
  );
  perform public.bluedeck_mark_notifications_read(crew, '/crew/tasks');
  perform pg_temp.expect(
    public.bluedeck_take_deliveries(10) = '[]', 'Something read still rings.'
  );
  -- However much was read, a short round still finds what was not.
  for number in 1..5 loop
    perform private.bluedeck_notify(
      crew, 'crew_removed', 'read ' || number, '/crew/tasks', '{}'
    );
  end loop;
  perform public.bluedeck_mark_notifications_read(crew, '/crew/tasks');
  perform private.bluedeck_notify(
    crew, 'team_invited', 'unread', '/dashboard', '{"name": "Pat"}'
  );
  taken := public.bluedeck_take_deliveries(2);
  perform pg_temp.expect(
    jsonb_array_length(taken) = 1
      and taken #>> '{0,notification,subject}' = 'unread'
      and (select count(*) = 1 from private.bluedeck_deliveries),
    'What was read keeps the rest waiting: ' || taken::text
  );
  perform pg_temp.start_over();

  -- Delivered, and a browser that no longer wants it.
  perform private.bluedeck_notify(
    crew, 'crew_removed', 'four', '/crew/tasks', '{"yacht": "M/Y One"}'
  );
  taken := public.bluedeck_take_deliveries(10);
  perform public.bluedeck_finish_deliveries(
    array[(taken #>> '{0,id}')::bigint], '{}'
  );
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_deliveries)
      and exists (select 1 from private.bluedeck_push_devices where id = device),
    'What arrived is not finished.'
  );
  perform private.bluedeck_notify(
    crew, 'crew_removed', 'five', '/crew/tasks', '{"yacht": "M/Y One"}'
  );
  perform public.bluedeck_finish_deliveries('{}', array[device]);
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_deliveries)
      and not exists (select 1 from private.bluedeck_push_devices),
    'A browser that is gone still gets messages.'
  );

  -- Messages: one line for a conversation, with what was written last.
  phone := pg_temp.device(crew, 'phone');
  conversation := (
    public.bluedeck_open_conversation(
      captain, 'crew_member',
      (
        select place.id::text from public.yacht_crew_memberships as place
        where place.yacht_id = yacht
          and place.crew_profile_id = pg_temp.profile_of(crew)
      ),
      null
    ) ->> 'conversationId'
  )::uuid;
  perform pg_temp.say(captain, conversation, 'Good morning');
  perform pg_temp.say(captain, conversation, 'Please check the rafts');
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    jsonb_array_length(taken) = 1
      and taken #>> '{0,conversation,name}' = 'Kay Captain'
      and taken #>> '{0,conversation,text}' = 'Please check the rafts'
      and (taken #>> '{0,conversation,count}')::integer = 2
      and (taken #>> '{0,conversation,id}')::uuid = conversation
      and taken #> '{0,notification}' = 'null',
    'A message does not ring once: ' || taken::text
  );
  -- Another one while the first is still on its way.
  perform pg_temp.say(captain, conversation, 'And the lines');
  perform public.bluedeck_finish_deliveries(
    array[(taken #>> '{0,id}')::bigint], '{}'
  );
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    taken #>> '{0,conversation,text}' = 'And the lines',
    'A message that came in between does not ring.'
  );
  perform pg_temp.say(captain, conversation, 'One more');
  perform public.bluedeck_mark_conversation_read(
    crew, conversation,
    (select max(message.id) from private.bluedeck_messages as message)
  );
  perform pg_temp.expect(
    public.bluedeck_take_deliveries(10) = '[]'
      and pg_temp.told(captain) = '{}',
    'A message that was read still rings.'
  );

  -- Blocked: nothing from this person any more.
  perform pg_temp.start_over();
  perform pg_temp.say(captain, conversation, 'Where are you?');
  perform private.bluedeck_notify(
    crew, 'crew_invited', 'six', '/invitations/six', '{}', captain
  );
  perform private.bluedeck_notify(
    crew, 'crew_invited', 'seven', '/invitations/seven', '{}', partner
  );
  perform public.bluedeck_block_member(crew, 'conversation', conversation::text, null);
  perform pg_temp.expect(
    pg_temp.told(crew) = array['crew_invited']
      and pg_temp.link_to(crew, 'crew_invited') = '/invitations/seven'
      and not exists (
        select 1 from private.bluedeck_deliveries as waiting
        where waiting.conversation_id is not null
      ),
    'A blocked person is still announced.'
  );

  -- A suspended member hears nothing.
  update auth.users set banned_until = now() + interval '1 year' where id = crew;
  perform pg_temp.expect(
    public.bluedeck_take_deliveries(10) = '[]', 'A suspended member is told.'
  );
  update auth.users set banned_until = null where id = crew;
end;
$delivery$;

do $mail$
declare
  captain uuid := pg_temp.kept('captain');
  admin uuid := pg_temp.kept('admin');
  taken jsonb;
begin
  perform pg_temp.start_over();
  perform pg_temp.expect(
    pg_temp.refusal(format(
      'select public.bluedeck_save_mail_key(%L, %L)',
      captain, 'key-of-the-mail-service'
    )) = '42501',
    'Somebody other than an administrator enters the key.'
  );
  perform private.bluedeck_notify(
    captain, 'job_ended', 'one', '/hiring/jobs/one', '{}'
  );
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_deliveries)
      and public.bluedeck_read_notification_settings(captain, gen_random_uuid())
        ->> 'sendsEmail' = 'false',
    'An e-mail waits although nothing can send it.'
  );
  perform public.bluedeck_save_mail_key(admin, 'key-of-the-mail-service');
  perform pg_temp.expect(
    public.bluedeck_read_delivery_keys() ->> 'mailKey' = 'key-of-the-mail-service'
      and public.bluedeck_read_notification_settings(captain, gen_random_uuid())
        ->> 'sendsEmail' = 'true',
    'The key of the mail service is not kept.'
  );

  -- After ten minutes, with everything else that waits; the work on board
  -- never by e-mail.
  perform private.bluedeck_notify(
    captain, 'job_ended', 'two', '/hiring/jobs/two', '{}'
  );
  perform private.bluedeck_notify(
    captain, 'checklist_done', 'three', '/yachts/three', '{}'
  );
  perform private.bluedeck_notify(
    captain, 'invitation_answered', 'four', '/yachts/four', '{}'
  );
  perform pg_temp.expect(
    (
      select count(*) = 2
        and bool_and(waiting.due_at = statement_timestamp() + interval '10 minutes')
      from private.bluedeck_deliveries as waiting
    )
      and public.bluedeck_take_deliveries(10) = '[]',
    'An e-mail goes out at once, or for everything.'
  );
  update private.bluedeck_deliveries as waiting
  set due_at = now() - interval '1 second'
  where waiting.id = (select min(first.id) from private.bluedeck_deliveries as first);
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    jsonb_array_length(taken) = 2
      and taken #>> '{0,email}' = pg_temp.address(captain)
      and taken #>> '{1,email}' = pg_temp.address(captain)
      and (taken #>> '{1,userId}')::uuid = captain
      and taken #> '{0,device}' = 'null'
      and taken #>> '{0,language}' = 'en',
    'What waits does not go out in one e-mail: ' || taken::text
  );
  perform public.bluedeck_finish_deliveries(
    array[(taken #>> '{0,id}')::bigint, (taken #>> '{1,id}')::bigint], '{}'
  );
  perform private.bluedeck_notify(
    captain, 'job_ended', 'five', '/hiring/jobs/five', '{}'
  );
  perform pg_temp.expect(
    (
      select waiting.due_at = statement_timestamp() + interval '3 hours'
      from private.bluedeck_deliveries as waiting
    ),
    'One e-mail comes right after the other.'
  );
  -- Also what came up while the e-mail was on its way.
  perform pg_temp.hurry();
  taken := public.bluedeck_take_deliveries(10);
  update private.bluedeck_notification_settings set emailed_at = null
  where user_id = captain;
  perform private.bluedeck_notify(
    captain, 'job_ended', 'on the way', '/hiring/jobs/way', '{}'
  );
  perform public.bluedeck_finish_deliveries(
    array[(taken #>> '{0,id}')::bigint], '{}'
  );
  perform pg_temp.expect(
    (
      select waiting.due_at = statement_timestamp() + interval '3 hours'
      from private.bluedeck_deliveries as waiting
    ),
    'A second e-mail follows the one that was on its way.'
  );
  -- Switched off while it was waiting.
  perform public.bluedeck_save_notification_settings(captain, null, null, false);
  perform pg_temp.hurry();
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    taken = '[]' and not exists (select 1 from private.bluedeck_deliveries),
    'An e-mail goes out after e-mails were switched off.'
  );
  perform public.bluedeck_save_notification_settings(captain, null, null, true);
  perform private.bluedeck_notify(
    captain, 'job_ended', 'topic', '/hiring/jobs/topic', '{}'
  );
  perform public.bluedeck_save_notification_settings(captain, null, array['work'], null);
  perform pg_temp.hurry();
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    taken = '[]' and not exists (select 1 from private.bluedeck_deliveries),
    'Something goes out after its topic was switched off.'
  );
  perform public.bluedeck_save_notification_settings(captain, null, '{}', null);
  update private.bluedeck_notification_settings set emailed_at = null
  where user_id = captain;
  -- What was read meanwhile does not bring the rest forward.
  perform pg_temp.start_over();
  perform private.bluedeck_notify(
    captain, 'job_ended', 'read', '/hiring/jobs/read', '{}'
  );
  perform private.bluedeck_notify(
    captain, 'job_ended', 'unread', '/hiring/jobs/unread', '{}'
  );
  update private.bluedeck_deliveries as waiting
  set due_at = now() - interval '1 second'
  where waiting.id = (select min(first.id) from private.bluedeck_deliveries as first);
  perform public.bluedeck_mark_notifications_read(captain, '/hiring/jobs/read');
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    taken = '[]' and (select count(*) = 1 from private.bluedeck_deliveries),
    'An e-mail goes out too early: ' || taken::text
  );
  perform pg_temp.start_over();
  perform public.bluedeck_save_notification_settings(captain, null, null, false);
  perform private.bluedeck_notify(
    captain, 'job_ended', 'six', '/hiring/jobs/six', '{}'
  );
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_deliveries)
      and pg_temp.told(captain) = array['job_ended'],
    'Somebody who wants no e-mails gets one.'
  );
  perform public.bluedeck_save_notification_settings(captain, null, null, true);
  perform private.bluedeck_notify(
    captain, 'job_ended', 'seven', '/hiring/jobs/seven', '{}'
  );
  perform public.bluedeck_save_mail_key(admin, null);
  perform pg_temp.hurry();
  taken := public.bluedeck_take_deliveries(10);
  perform pg_temp.expect(
    taken = '[]' and not exists (select 1 from private.bluedeck_deliveries),
    'E-mails go out after the key was taken away.'
  );
end;
$mail$;

do $site$
declare
  crew uuid := pg_temp.kept('crew');
  captain uuid := pg_temp.kept('captain');
  page jsonb;
  oldest bigint;
begin
  perform pg_temp.start_over();
  for number in 1..5 loop
    perform private.bluedeck_notify(
      crew, 'crew_removed', number::text, '/crew/tasks',
      jsonb_build_object('yacht', 'M/Y ' || number, 'empty', null)
    );
  end loop;
  perform private.bluedeck_notify(
    crew, 'crew_removed', 'long', '/crew/tasks',
    jsonb_build_object('yacht', repeat('x', 5000), 'count', 3)
  );
  perform pg_temp.expect(
    (
      select entry.facts = jsonb_build_object('yacht', repeat('x', 160), 'count', 3)
      from private.bluedeck_notifications as entry
      where entry.subject = 'long'
    ),
    'A name without an end fills a whole message.'
  );
  delete from private.bluedeck_notifications where subject = 'long';
  perform private.bluedeck_notify(crew, 'job_match', 'x', '/jobs/x', '{}');
  page := public.bluedeck_list_notifications(crew, null, 4);
  oldest := (page #>> '{notifications,3,id}')::bigint;
  perform pg_temp.expect(
    jsonb_array_length(page -> 'notifications') = 4
      and (page ->> 'more')::boolean
      and page #>> '{notifications,0,kind}' = 'job_match'
      and page #> '{notifications,1,facts}' = '{"yacht": "M/Y 5"}'
      and page #> '{notifications,1,read}' = 'false'
      and page #>> '{notifications,1,link}' = '/crew/tasks',
    'The list is wrong: ' || page::text
  );
  page := public.bluedeck_list_notifications(crew, oldest, 4);
  perform pg_temp.expect(
    jsonb_array_length(page -> 'notifications') = 2
      and not (page ->> 'more')::boolean
      and page #>> '{notifications,1,facts,yacht}' = 'M/Y 1'
      and public.bluedeck_list_notifications(captain) =
        '{"notifications": [], "more": false}',
    'The older entries are wrong: ' || page::text
  );
  page := public.bluedeck_unread_overview(crew);
  perform pg_temp.expect(
    (page ->> 'notifications')::integer = 6
      and page -> 'links' = '["/crew/tasks", "/jobs/x"]'
      and page ->> 'language' = 'tr'
      and (page ->> 'conversations')::integer = 1,
    'The bell is wrong: ' || page::text
  );
  perform public.bluedeck_mark_notifications_read(crew, '/jobs/x');
  perform pg_temp.expect(
    public.bluedeck_unread_overview(crew) ->> 'notifications' = '5',
    'Opening a page does not mark its entries as read.'
  );
  perform public.bluedeck_mark_notifications_read(crew, null, oldest);
  perform pg_temp.expect(
    public.bluedeck_unread_overview(crew) ->> 'notifications' = '2',
    'More is marked as read than was seen.'
  );
  perform public.bluedeck_mark_notifications_read(crew);
  perform pg_temp.expect(
    public.bluedeck_unread_overview(crew) ->> 'notifications' = '2',
    'Everything is marked as read without a reason.'
  );

  -- What is not named stays.
  perform public.bluedeck_save_notification_settings(crew, null, null, false);
  perform public.bluedeck_save_notification_settings(crew, 'en', array['work'], null);
  page := public.bluedeck_read_notification_settings(crew, gen_random_uuid());
  perform pg_temp.expect(
    page -> 'topicsOff' = '["work"]' and page -> 'byEmail' = 'false'
      and public.bluedeck_unread_overview(crew) ->> 'language' = 'en'
      and pg_temp.refusal(format(
        'select public.bluedeck_save_notification_settings(%L, null, array[%L], null)',
        crew, 'weather'
      )) = '23514',
    'The settings are not kept: ' || page::text
  );

  perform public.bluedeck_save_push_keys('public-1', 'private-1');
  perform public.bluedeck_save_push_keys('public-2', 'private-2');
  perform pg_temp.expect(
    public.bluedeck_read_delivery_keys() ->> 'publicKey' = 'public-1'
      and public.bluedeck_read_delivery_keys() ->> 'privateKey' = 'private-1',
    'The keys the devices know were replaced.'
  );
  perform pg_temp.expect(
    public.bluedeck_is_wake_key(
      (select keys.wake_key from private.bluedeck_delivery_keys as keys)
    )
      and not public.bluedeck_is_wake_key('')
      and not public.bluedeck_is_wake_key(null),
    'Anybody can start a round of delivery.'
  );

  -- What somebody does never fails because of the note about it.
  perform private.bluedeck_notify(crew, 'no_such_kind', '1', '/jobs', '{}');
  perform private.bluedeck_notify(null, 'job_match', '1', '/jobs', '{}');
  perform private.bluedeck_notify(crew, 'team_invited', '1', '/dashboard', '{}', crew);
  perform pg_temp.expect(
    cardinality(pg_temp.told(crew)) = 6, 'An entry nobody needs was made.'
  );
end;
$site$;

do $farewell$
declare
  crew uuid := pg_temp.kept('crew');
  captain uuid := pg_temp.kept('captain');
  copy jsonb;
begin
  perform pg_temp.device(crew, 'phone');
  copy := public.bluedeck_export_account(crew);
  perform pg_temp.expect(
    jsonb_array_length(copy -> 'notifications') = 6
      and copy #>> '{notificationSettings,language}' = 'en'
      and copy #>> '{devices,0,language}' = 'tr'
      and not copy::text like '%push.example.invalid%'
      and jsonb_array_length(copy -> 'jobAlerts') = 9
      and copy ? 'conversations' and copy ? 'blockedPeople',
    'The data copy leaves out the notifications.'
  );

  update private.bluedeck_notifications
  set created_at = now() - interval '91 days'
  where user_id = crew and kind = 'job_match';
  insert into cron.job_run_details (jobid, runid, status, start_time, end_time)
  values
    (1, 900000001, 'succeeded', now() - interval '8 days', now() - interval '8 days'),
    (1, 900000002, 'failed', now() - interval '8 days', null),
    (1, 900000003, 'succeeded', now() - interval '6 days', now() - interval '6 days');
  perform pg_temp.expect(
    private.bluedeck_run_retention_database_phase() -> 'purgedNotifications' = '1',
    'Old notifications are kept.'
  );
  perform pg_temp.expect(
    (
      select array_agg(run.runid) = array[900000003]::bigint[]
      from cron.job_run_details as run where run.runid >= 900000001
    ),
    'The lines of the scheduled jobs are never deleted.'
  );
  update private.bluedeck_push_devices
  set last_seen_at = now() - interval '181 days';
  perform private.bluedeck_run_retention_database_phase();
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_push_devices),
    'A device nobody used for half a year is kept.'
  );

  -- An entry about somebody goes with them, and so do their own.
  perform pg_temp.start_over();
  perform private.bluedeck_notify(
    captain, 'crew_left', 'one', '/yachts/one', '{"name": "Cleo Crew"}', crew
  );
  perform private.bluedeck_notify(crew, 'job_match', 'x', '/jobs/x', '{}');
  perform public.bluedeck_delete_account(crew);
  perform pg_temp.expect(
    not exists (select 1 from private.bluedeck_notifications)
      and not exists (
        select 1 from private.bluedeck_notification_settings where user_id = crew
      )
      and not exists (
        select 1 from private.bluedeck_job_alerts where user_id = crew
      ),
    'Something is left of a deleted member.'
  );
end;
$farewell$;

rollback;
