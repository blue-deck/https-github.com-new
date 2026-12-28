-- Transactional check of the own photo, the answer about the own account and
-- the count of faults. Isolated rows are rolled back at the end.

begin;

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

create temporary table kept (name text primary key, value text not null);

create function pg_temp.keep(p_name text, p_value text) returns void
language sql as $$
  insert into kept values (p_name, p_value)
  on conflict (name) do update set value = excluded.value;
$$;

create function pg_temp.kept(p_name text) returns text
language sql as $$
  select value from kept where name = p_name;
$$;

create function pg_temp.account(
  p_role text, p_name text, p_more jsonb default '{}', p_admin boolean default false
) returns uuid
language plpgsql as $$
declare
  person_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    person_id, 'authenticated', 'authenticated',
    'photo-' || person_id || '@example.invalid', '', now(),
    jsonb_build_object('bluedeck_admin', p_admin),
    jsonb_build_object('full_name', p_name) || p_more, now(), now()
  );
  insert into public.marketplace_entitlements (
    user_id, account_role, entitlement_source, posting_status
  )
  values (person_id, p_role, 'self_service', 'enabled')
  on conflict (user_id) do update
  set account_role = excluded.account_role;
  perform public.bluedeck_open_account(person_id);
  return person_id;
end;
$$;

create function pg_temp.file(p_name text) returns text
language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('crew-portfolio', p_name, '{"size":0}');
  select p_name;
$$;

create function pg_temp.photo_of(p_person uuid) returns text
language sql as $$
  select public.bluedeck_open_account(p_person) ->> 'photo';
$$;

-- A photo of the first dashboard: it stands in the data of the sign-in.
create function pg_temp.on_dashboard(p_person uuid, p_name text) returns text
language plpgsql as $$
declare
  file text := pg_temp.file(p_person || '/dashboard-1-' || p_name || '.jpg');
begin
  update auth.users
  set raw_user_meta_data = raw_user_meta_data || jsonb_build_object(
    'avatar_url', file,
    'avatar_path', file,
    'avatar_cleanup_paths', '',
    'phone', '+90'
  )
  where id = p_person;
  return file;
end;
$$;

create function pg_temp.dashboard_forgot(p_person uuid, p_name text)
returns boolean
language sql as $$
  select raw_user_meta_data ->> 'full_name' = p_name
    and raw_user_meta_data ->> 'phone' = '+90'
    and not raw_user_meta_data
      ?| array['avatar_url', 'avatar_path', 'avatar_cleanup_paths']
  from auth.users
  where id = p_person;
$$;

-- As the browser of the member does it on the profile page.
create function pg_temp.write_photo(p_person uuid, p_photo text) returns void
language plpgsql as $$
declare
  session_id uuid := gen_random_uuid();
begin
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (session_id, p_person, now(), now());
  perform set_config('request.jwt.claim.sub', p_person::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', p_person,
      'role', 'authenticated',
      'session_id', session_id,
      'amr', jsonb_build_array(jsonb_build_object('method', 'password'))
    )::text,
    true
  );
  set local role authenticated;
  update public.crew_profiles
  set profile_photo_url = p_photo
  where user_id = p_person;
  if not found then
    raise exception 'The member may not write the own profile';
  end if;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

-- 1. The own account ---------------------------------------------------------

do $check$
declare
  crew uuid := pg_temp.account('crew', 'Ada Deniz');
  overview jsonb := public.bluedeck_open_account(crew);
begin
  perform pg_temp.expect(
    overview ->> 'name' = 'Ada Deniz'
      and overview ->> 'photo' = ''
      and overview ->> 'profileId' = (
        select id::text from public.crew_profiles where user_id = crew
      )
      and overview ->> 'crewId' <> ''
      and (overview ->> 'complete')::boolean,
    'The account answer lacks the name, the photo or the profile'
  );
end;
$check$;

-- 2. One photo ---------------------------------------------------------------

do $check$
declare
  crew uuid := pg_temp.account('crew', 'Ada Deniz');
  other uuid := pg_temp.account('crew', 'Bora Ak');
  owner_account uuid := pg_temp.account('owner', 'Olivia Stone');
  own_file text := pg_temp.file(crew || '/dashboard-1-me.jpg');
  other_file text := pg_temp.file(other || '/dashboard-1-other.jpg');
  owner_file text := pg_temp.file(owner_account || '/dashboard-1-owner.jpg');
begin
  perform pg_temp.expect(
    not public.bluedeck_change_own_photo(crew, other_file),
    'Somebody else''s file became the own photo'
  );
  perform pg_temp.expect(
    not public.bluedeck_change_own_photo(crew, crew || '/dashboard-2-gone.jpg'),
    'A file that was never stored became the own photo'
  );
  perform pg_temp.expect(
    not public.bluedeck_change_own_photo(gen_random_uuid(), ''),
    'An unknown account got an answer'
  );
  perform pg_temp.expect(
    public.bluedeck_change_own_photo(crew, own_file),
    'The own photo was not taken'
  );
  perform pg_temp.expect(
    pg_temp.photo_of(crew) = own_file
      and exists (
        select 1
        from public.crew_profiles
        where user_id = crew and profile_photo_url = own_file
      ),
    'The own photo is not on the profile'
  );
  perform pg_temp.expect(
    private.bluedeck_portfolio_file_is_used(own_file),
    'The nightly job would remove a photo that is shown'
  );
  perform public.bluedeck_change_own_photo(owner_account, owner_file);
  perform pg_temp.expect(
    pg_temp.photo_of(owner_account) = owner_file,
    'An owner has no photo'
  );
  perform public.bluedeck_change_own_photo(crew, null);
  perform pg_temp.expect(
    pg_temp.photo_of(crew) = ''
      and not private.bluedeck_portfolio_file_is_used(own_file),
    'The own photo could not be taken away'
  );
end;
$check$;

-- An owner who had a photo only on the dashboard keeps seeing it until the
-- next one.
do $check$
declare
  owner_account uuid := pg_temp.account('owner', 'Cem Ay');
  old_file text := pg_temp.on_dashboard(owner_account, 'old');
  new_file text := pg_temp.file(owner_account || '/dashboard-2-new.jpg');
begin
  perform pg_temp.expect(
    pg_temp.photo_of(owner_account) = old_file
      and (
        select coalesce(profile_photo_url, '')
        from public.crew_profiles
        where user_id = owner_account
      ) = '',
    'The old photo of the dashboard is gone, or everybody sees it now'
  );
  perform public.bluedeck_change_own_photo(owner_account, new_file);
  perform pg_temp.expect(
    pg_temp.photo_of(owner_account) = new_file,
    'The new photo did not take the place of the old one'
  );
  perform pg_temp.expect(
    pg_temp.dashboard_forgot(owner_account, 'Cem Ay'),
    'The old photo is still written down, or something else is lost'
  );
  perform pg_temp.expect(
    not private.bluedeck_portfolio_file_is_used(old_file),
    'The file of the old photo stays for ever'
  );

  perform pg_temp.on_dashboard(owner_account, 'older');
  perform public.bluedeck_change_own_photo(owner_account, null);
  perform pg_temp.on_dashboard(owner_account, 'oldest');
  perform public.bluedeck_change_own_photo(owner_account, null);
  perform pg_temp.expect(
    pg_temp.photo_of(owner_account) = ''
      and pg_temp.dashboard_forgot(owner_account, 'Cem Ay'),
    'An owner could not take the old photo of the dashboard away'
  );
end;
$check$;

-- Crew see the photo that others see, never the one of the old dashboard. On
-- the profile page they write the profile themselves.
do $check$
declare
  crew uuid := pg_temp.account('crew', 'Cem Ay');
  old_file text := pg_temp.on_dashboard(crew, 'old');
  new_file text := pg_temp.file(crew || '/dashboard-2-new.jpg');
begin
  perform pg_temp.expect(
    pg_temp.photo_of(crew) = '',
    'A photo that nobody else sees is shown as the photo of the profile'
  );

  perform pg_temp.write_photo(crew, new_file);
  perform pg_temp.expect(
    pg_temp.photo_of(crew) = new_file
      and pg_temp.dashboard_forgot(crew, 'Cem Ay')
      and not private.bluedeck_portfolio_file_is_used(old_file),
    'The profile page left the old photo of the dashboard behind'
  );

  -- Something else on the profile was changed.
  perform pg_temp.on_dashboard(crew, 'another');
  perform pg_temp.write_photo(crew, new_file);
  perform pg_temp.expect(
    not pg_temp.dashboard_forgot(crew, 'Cem Ay'),
    'The old photo was forgotten although no photo was changed'
  );

  perform pg_temp.write_photo(crew, '');
  perform pg_temp.expect(
    pg_temp.photo_of(crew) = ''
      and pg_temp.dashboard_forgot(crew, 'Cem Ay')
      and not private.bluedeck_portfolio_file_is_used(new_file),
    'A photo that was removed on the profile page came back'
  );
end;
$check$;

-- 3. Faults ------------------------------------------------------------------

do $check$
declare
  admin_account uuid := pg_temp.account('management', 'Admin', '{}', true);
  crew uuid := pg_temp.account('crew', 'Ada Deniz');
  listed jsonb;
begin
  delete from private.bluedeck_site_errors where true;
  perform public.bluedeck_note_site_error(
    'browser', '/jobs/[id]', 'x is not a function', 'at Page', 'a1'
  );
  perform public.bluedeck_note_site_error(
    'browser', '/jobs/[id]', 'x is not a function', 'at Page (2)', 'a2'
  );
  perform public.bluedeck_note_site_error('server', '', repeat('y', 900), null, null);
  listed := public.bluedeck_list_site_errors(admin_account);
  perform pg_temp.expect(
    jsonb_array_length(listed) = 2
      and public.bluedeck_count_site_errors() = 2
      and (
        select fault ->> 'times' = '2'
          and fault ->> 'detail' = 'at Page (2)'
          and fault ->> 'build' = 'a2'
        from jsonb_array_elements(listed) as fault
        where fault ->> 'side' = 'browser'
      )
      and (
        select fault ->> 'place' = '/' and length(fault ->> 'message') = 500
        from jsonb_array_elements(listed) as fault
        where fault ->> 'side' = 'server'
      ),
    'The same fault is not counted as one, or a long one is not cut'
  );

  begin
    perform public.bluedeck_list_site_errors(crew);
    raise exception 'A member reads the faults';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.bluedeck_forget_site_error(
      crew, (listed -> 0 ->> 'id')::uuid
    );
    raise exception 'A member deletes a fault';
  exception when insufficient_privilege then
    null;
  end;

  perform pg_temp.expect(
    public.bluedeck_forget_site_error(
      admin_account, (listed -> 0 ->> 'id')::uuid
    ),
    'A fault that was looked after could not be taken off the list'
  );
  perform pg_temp.expect(
    not public.bluedeck_forget_site_error(
      admin_account, (listed -> 0 ->> 'id')::uuid
    )
      and jsonb_array_length(
        public.bluedeck_list_site_errors(admin_account)
      ) = 1,
    'A fault that was looked after is still there'
  );

  update private.bluedeck_site_errors
  set last_at = now() - interval '31 days'
  where true;
  perform public.bluedeck_note_site_error('server', '/api/jobs', 'fresh', '', '');
  perform pg_temp.expect(
    private.bluedeck_purge_site_errors() = 1,
    'Old faults stay, or fresh ones go'
  );

  -- Somebody makes up faults without end.
  update private.bluedeck_site_errors
  set last_at = now() - interval '2 days'
  where message = 'fresh';
  insert into private.bluedeck_site_errors (
    fingerprint, side, place, message, last_at
  )
  select 'made-up-' || number, 'browser', '/', 'made up ' || number,
    now() - number * interval '1 minute'
  from generate_series(1, 600) as number;
  perform public.bluedeck_note_site_error('browser', '/', 'one more', '', '');
  listed := public.bluedeck_list_site_errors(admin_account);
  perform pg_temp.expect(
    (
      select count(*) = 250
        and bool_or(message = 'one more')
        and bool_or(message = 'made up 249')
      from private.bluedeck_site_errors
      where side = 'browser'
    ),
    'Made-up faults fill the table, or the newest ones are missing'
  );
  perform pg_temp.expect(
    jsonb_array_length(listed) = 101
      and listed -> 0 ->> 'message' = 'one more'
      and listed -> 100 ->> 'message' = 'fresh',
    'Made-up faults of browsers hide a fault of the server'
  );
end;
$check$;

-- Rights ---------------------------------------------------------------------

do $check$
begin
  perform pg_temp.expect(
    not exists (
      select 1
      from unnest(array['anon', 'authenticated', 'service_role']) as role_name,
        unnest(array['select', 'insert', 'update', 'delete']) as right_name
      where has_table_privilege(
        role_name, 'private.bluedeck_site_errors', right_name
      )
    ),
    'A role reaches the table of the faults'
  );
  perform pg_temp.expect(
    not exists (
      select 1
      from unnest(array[
        'public.bluedeck_change_own_photo(uuid,text)',
        'public.bluedeck_note_site_error(text,text,text,text,text)',
        'public.bluedeck_list_site_errors(uuid)',
        'public.bluedeck_count_site_errors()',
        'public.bluedeck_forget_site_error(uuid,uuid)'
      ]) as function_name
      where has_function_privilege('anon', function_name, 'execute')
        or has_function_privilege('authenticated', function_name, 'execute')
        or not has_function_privilege('service_role', function_name, 'execute')
    ),
    'A browser may call a function of the server'
  );
  perform pg_temp.expect(
    not has_function_privilege(
      'service_role', 'private.bluedeck_account_overview(uuid)', 'execute'
    )
      and not has_function_privilege(
        'authenticated', 'private.bluedeck_purge_site_errors()', 'execute'
      )
      and not has_function_privilege(
        'authenticated',
        'private.bluedeck_forget_dashboard_photo(uuid)',
        'execute'
      ),
    'An inner function can be called from outside'
  );
end;
$check$;

rollback;
