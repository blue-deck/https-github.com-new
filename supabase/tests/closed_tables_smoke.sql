-- Transactional check that the database answers only the server of the site:
-- a browser reads and writes no record, and it stores files in its own folders
-- only. Isolated rows are rolled back at the end.

begin;

create function pg_temp.expect(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception '%', p_message;
  end if;
end;
$$;

-- 1. Records ----------------------------------------------------------------

-- What a later migration adds.
create table public.bluedeck_added_later (id bigserial primary key, note text);
create function public.bluedeck_added_later() returns int
language sql as 'select 1';
create function private.bluedeck_added_later() returns int
language sql as 'select 1';

do $$
declare
  browser name;
  place record;
begin
  foreach browser in array array['anon', 'authenticated']::name[]
  loop
    for place in
      select
        relation.oid,
        relation.oid::regclass::text as name,
        relation.relkind
      from pg_class as relation
      where relation.relnamespace in (
          'public'::regnamespace, 'private'::regnamespace
        )
        and relation.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
    loop
      perform pg_temp.expect(
        case when place.relkind = 'S' then
          not has_sequence_privilege(
            browser, place.oid, 'usage, select, update'
          )
        else
          not has_table_privilege(
            browser, place.oid,
            'select, insert, update, delete, truncate, references, trigger'
          )
            and not has_any_column_privilege(
              browser, place.oid, 'select, insert, update, references'
            )
        end,
        browser || ' reaches ' || place.name
      );
    end loop;

    perform pg_temp.expect(
      (
        select coalesce(array_agg(function.proname order by function.proname), '{}')
        from pg_proc as function
        where function.pronamespace in (
            'public'::regnamespace, 'private'::regnamespace
          )
          and has_function_privilege(browser, function.oid, 'execute')
      ) = case when browser = 'authenticated'
        then array['bluedeck_may_store_file', 'bluedeck_may_take_back_file']
        else '{}'
      end::name[],
      browser || ' calls more than the two questions about files'
    );
  end loop;

  perform pg_temp.expect(
    not exists (
      select 1 from pg_policies where schemaname in ('public', 'private')
    ),
    'a rule opens a table to browsers'
  );
  perform pg_temp.expect(
    not exists (
      select 1
      from pg_class
      where relnamespace in (
          'public'::regnamespace, 'private'::regnamespace,
          to_regnamespace('legacy')
        )
        and relkind in ('r', 'p')
        and not relrowsecurity
        and relname <> 'bluedeck_added_later'
    ),
    'a table is open without rules'
  );

  -- The server of the site keeps what it needs.
  perform pg_temp.expect(
    has_table_privilege(
      'service_role', 'public.bluedeck_added_later',
      'select, insert, update, delete'
    )
      and has_function_privilege(
        'service_role', 'public.bluedeck_added_later()', 'execute'
      )
      and not has_function_privilege(
        'service_role', 'private.bluedeck_added_later()', 'execute'
      ),
    'the server does not reach what is added later'
  );
end;
$$;

-- A browser gets the same answer everywhere, whoever is signed in.
do $$
declare
  browser name;
begin
  foreach browser in array array['anon', 'authenticated']::name[]
  loop
    perform set_config('role', browser, true);
    begin
      perform 1 from public.crew_profiles;
      raise exception '% reads the profiles', browser;
    exception when insufficient_privilege then
      null;
    end;
    begin
      insert into public.yachts (name) values ('Opened');
      raise exception '% adds a yacht', browser;
    exception when insufficient_privilege then
      null;
    end;
    perform set_config('role', 'postgres', true);
  end loop;
end;
$$;

-- The tables of the first version of the site, as long as they are kept.
do $$
declare
  reader name;
begin
  if to_regnamespace('legacy') is null then
    return;
  end if;
  foreach reader in array array['anon', 'authenticated', 'service_role']::name[]
  loop
    perform pg_temp.expect(
      not has_schema_privilege(reader, 'legacy', 'usage')
        and not exists (
          select 1
          from pg_class
          where relnamespace = to_regnamespace('legacy')
            and relkind in ('r', 'p')
            and has_table_privilege(
              reader, oid, 'select, insert, update, delete'
            )
        ),
      reader || ' reaches the old tables'
    );
  end loop;
  -- They hold on to nothing and nobody.
  perform pg_temp.expect(
    not exists (
      select 1
      from pg_constraint as link
      inner join pg_class as source on source.oid = link.conrelid
      inner join pg_class as target on target.oid = link.confrelid
      where link.contype = 'f'
        and (
          source.relnamespace = to_regnamespace('legacy')
            and target.relnamespace <> to_regnamespace('legacy')
            and link.confdeltype not in ('c', 'n')
          or source.relnamespace <> to_regnamespace('legacy')
            and target.relnamespace = to_regnamespace('legacy')
        )
    ),
    'an old table stands in the way of a current one'
  );
end;
$$;

-- 2. Files ------------------------------------------------------------------

create function pg_temp.account(p_name text, p_role text) returns uuid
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
    'closed-' || person_id || '@example.invalid', '', now(), '{}',
    jsonb_build_object('full_name', p_name), now(), now()
  );
  insert into public.marketplace_entitlements (
    user_id, account_role, entitlement_source, posting_status
  )
  values (person_id, p_role, 'self_service', 'enabled')
  on conflict (user_id) do update
  set account_role = excluded.account_role;
  perform public.bluedeck_open_account(person_id);
  -- The session has the number of its account.
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (person_id, person_id, now(), now());
  return person_id;
end;
$$;

create function pg_temp.profile_of(p_person uuid) returns uuid
language sql as $$
  select id from public.crew_profiles where user_id = p_person;
$$;

create function pg_temp.sign_in(p_person uuid) returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', p_person, 'role', 'authenticated', 'session_id', p_person,
      'amr', jsonb_build_array(jsonb_build_object('method', 'password'))
    )::text,
    true
  );
  perform set_config('role', 'authenticated', true);
end;
$$;

create function pg_temp.sign_out() returns void
language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- Whether somebody may put a file there. The file itself does not stay.
create function pg_temp.stores(
  p_person uuid, p_bucket text, p_name text, p_owner uuid default null
)
returns boolean
language plpgsql as $$
begin
  perform pg_temp.sign_in(p_person);
  begin
    insert into storage.objects (bucket_id, name, owner_id, metadata)
    values (
      p_bucket, p_name, coalesce(p_owner, p_person)::text, '{"size": 1000}'
    );
    raise exception using errcode = 'BDOK1';
  exception
    when sqlstate 'BDOK1' then
      perform pg_temp.sign_out();
      return true;
    -- The rule refuses, or already the count of files in a folder does because
    -- there is no such account, profile or yacht.
    when insufficient_privilege or foreign_key_violation or check_violation then
      perform pg_temp.sign_out();
      return false;
  end;
end;
$$;

create function pg_temp.keep_file(p_person uuid, p_bucket text, p_name text)
returns text
language sql as $$
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values (p_bucket, p_name, p_person::text, '{"size": 1000}')
  returning name;
$$;

create function pg_temp.finds(p_person uuid, p_name text) returns boolean
language plpgsql as $$
declare
  found_files int;
begin
  perform pg_temp.sign_in(p_person);
  select count(*) into found_files from storage.objects where name = p_name;
  perform pg_temp.sign_out();
  return found_files = 1;
end;
$$;

create function pg_temp.takes_back(p_person uuid, p_name text) returns boolean
language plpgsql as $$
declare
  removed int;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  perform pg_temp.sign_in(p_person);
  delete from storage.objects where name = p_name;
  get diagnostics removed = row_count;
  perform pg_temp.sign_out();
  return removed = 1;
end;
$$;

create function pg_temp.changes(p_person uuid, p_name text) returns boolean
language plpgsql as $$
declare
  changed int;
begin
  perform pg_temp.sign_in(p_person);
  update storage.objects set metadata = '{"size": 1}' where name = p_name;
  get diagnostics changed = row_count;
  perform pg_temp.sign_out();
  return changed > 0;
end;
$$;

grant execute on all functions in schema pg_temp
  to authenticated, service_role;

do $$
declare
  elif uuid := pg_temp.account('Elif Sahin', 'crew');
  mert uuid := pg_temp.account('Mert Isik', 'crew');
  kaan uuid := pg_temp.account('Kaan Demir', 'captain');
  olivia uuid := pg_temp.account('Olivia Stone', 'owner');
  max uuid := pg_temp.account('Max Lang', 'management');
  person uuid;
  yacht uuid;
  other_yacht uuid;
  list uuid;
  task uuid;
  place text;
  path text;
  answer jsonb;
begin
  insert into public.yachts (name, owner_id) values ('Deniz', kaan)
  returning id into yacht;
  insert into public.yachts (name, owner_id) values ('Boreas', olivia)
  returning id into other_yacht;
  insert into public.yacht_crew_memberships (
    yacht_id, crew_profile_id, position, department, status
  )
  values
    (yacht, pg_temp.profile_of(elif), 'Deckhand', 'Deck', 'active'),
    (yacht, pg_temp.profile_of(mert), 'Deckhand', 'Deck', 'active');
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  list := public.bluedeck_create_checklist(
    kaan,
    jsonb_build_object(
      'yacht_id', yacht, 'title', 'Morning round', 'department', 'Deck',
      'checklist_type', 'Safety', 'assigned_to', pg_temp.profile_of(elif),
      'due_date', null, 'recurrence_enabled', false,
      'items', '{"frequency":"one-time","tasks":["Rinse the deck"]}'::jsonb
    ),
    '[{"text":"Rinse the deck"}]'
  );
  select id into task from public.yacht_checklist_items
  where checklist_id = list;
  perform pg_temp.sign_out();

  -- Everybody has a photo of the account.
  foreach person in array array[elif, kaan, olivia, max]
  loop
    perform pg_temp.expect(
      pg_temp.stores(
        person, 'crew-portfolio', person || '/dashboard-1.webp'
      )
        and not pg_temp.stores(
          person, 'crew-portfolio', person || '/other-1.webp'
        )
        and not pg_temp.stores(
          person, 'crew-portfolio', mert || '/dashboard-1.webp'
        ),
      'an account stores its own photo'
    );
  end loop;

  -- A gallery and documents belong to crew and captains.
  foreach place in array array['crew-portfolio', 'crew-documents']
  loop
    perform pg_temp.expect(
      pg_temp.stores(elif, place, pg_temp.profile_of(elif) || '/1.webp')
        and pg_temp.stores(kaan, place, pg_temp.profile_of(kaan) || '/1.webp')
        and not pg_temp.stores(
          olivia, place, pg_temp.profile_of(olivia) || '/1.webp'
        )
        and not pg_temp.stores(max, place, pg_temp.profile_of(max) || '/1.webp')
        and not pg_temp.stores(
          elif, place, pg_temp.profile_of(mert) || '/1.webp'
        ),
      'crew and captains fill their own folder of ' || place
    );
  end loop;

  -- The papers of a yacht.
  perform pg_temp.expect(
    pg_temp.stores(kaan, 'documents', yacht || '/registry.pdf')
      and pg_temp.stores(olivia, 'documents', other_yacht || '/registry.pdf')
      and not pg_temp.stores(kaan, 'documents', other_yacht || '/registry.pdf')
      and not pg_temp.stores(elif, 'documents', yacht || '/registry.pdf'),
    'the papers of a yacht come from its captain'
  );

  -- The photos of a task.
  path := yacht || '/manual-checklist/' || gen_random_uuid() || '/before.webp';
  perform pg_temp.expect(
    pg_temp.stores(kaan, 'task-photos', path)
      and not pg_temp.stores(elif, 'task-photos', path)
      and not pg_temp.stores(olivia, 'task-photos', path)
      and pg_temp.stores(
        elif, 'task-photos', yacht || '/' || task || '/after.webp'
      )
      and not pg_temp.stores(
        mert, 'task-photos', yacht || '/' || task || '/after.webp'
      )
      and not pg_temp.stores(
        elif, 'task-photos', other_yacht || '/' || task || '/after.webp'
      )
      and not pg_temp.stores(
        elif, 'task-photos', yacht || '/' || gen_random_uuid() || '/after.webp'
      ),
    'a task takes photos of its captain and of who does it'
  );

  -- Everything else comes from the server.
  foreach place in array array['yacht-photos', 'yacht-documents', 'blog-media']
  loop
    foreach path in array array[
      kaan || '/1.webp', yacht || '/1.webp',
      pg_temp.profile_of(kaan) || '/1.webp', '1.webp'
    ]
    loop
      perform pg_temp.expect(
        not pg_temp.stores(kaan, place, path), 'no browser fills ' || place
      );
    end loop;
  end loop;

  -- A file has the name of who stores it, and a plain address.
  perform pg_temp.expect(
    not pg_temp.stores(
      elif, 'crew-portfolio', elif || '/dashboard-1.webp', mert
    ),
    'nobody stores a file for somebody else'
  );
  foreach path in array array[
    '/../' || pg_temp.profile_of(mert) || '/1.webp', '/a b.webp',
    '/1.webp?size=large', '/<b>.webp', '/' || repeat('x', 1024)
  ]
  loop
    perform pg_temp.expect(
      not pg_temp.stores(
        elif, 'crew-portfolio', pg_temp.profile_of(elif) || path
      ),
      'a strange address is taken: ' || path
    );
  end loop;

  -- As long as no record shows a file, only the member who stored it finds it
  -- and takes it back. Nobody changes it.
  foreach place in array array[
    'crew-portfolio', 'crew-documents', 'documents', 'task-photos'
  ]
  loop
    path := pg_temp.keep_file(
      elif, place,
      case when place like 'crew-%' then pg_temp.profile_of(elif) else yacht end
        || '/left-' || place || '.webp'
    );
    perform pg_temp.expect(
      pg_temp.finds(elif, path)
        and not pg_temp.finds(mert, path)
        and not pg_temp.takes_back(mert, path)
        and not pg_temp.changes(elif, path)
        and pg_temp.takes_back(elif, path),
      'an unused file goes back to who stored it: ' || place
    );
  end loop;
  foreach place in array array['yacht-photos', 'yacht-documents', 'blog-media']
  loop
    path := pg_temp.keep_file(kaan, place, yacht || '/' || place || '.webp');
    perform pg_temp.expect(
      not pg_temp.finds(kaan, path) and not pg_temp.takes_back(kaan, path),
      'only the server removes files from ' || place
    );
  end loop;

  -- A file that a record shows stays, and its place is taken.
  path := pg_temp.keep_file(
    elif, 'crew-portfolio', pg_temp.profile_of(elif) || '/deck.webp'
  );
  insert into public.crew_portfolio_photos (crew_profile_id, image_url)
  values (pg_temp.profile_of(elif), path);
  perform pg_temp.expect(
    not pg_temp.finds(elif, path)
      and not pg_temp.takes_back(elif, path)
      and not pg_temp.changes(elif, path),
    'a photo of the gallery is taken away by the server only'
  );
  -- The server asks the same before it removes the file of a deleted photo;
  -- immutable_job_application_snapshots_smoke.sql tries it with an application.
  perform set_config('role', 'service_role', true);
  perform pg_temp.expect(
    public.bluedeck_crew_photo_is_used(path)
      and not public.bluedeck_crew_photo_is_used(path || '.webp'),
    'the server removes a photo that is still shown'
  );
  perform pg_temp.sign_out();
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where name = path;
  perform pg_temp.expect(
    not pg_temp.stores(elif, 'crew-portfolio', path),
    'another photo slips into the gallery'
  );

  path := pg_temp.keep_file(
    elif, 'task-photos', yacht || '/' || task || '/after.webp'
  );
  perform pg_temp.expect(
    pg_temp.finds(elif, path) and not pg_temp.finds(kaan, path),
    'a photo is found by who stored it until its task shows it'
  );
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  answer := public.bluedeck_set_checklist_task_photo(elif, list, task, path);
  perform pg_temp.sign_out();
  perform pg_temp.expect(
    answer ->> 'ok' = 'true'
      and not pg_temp.finds(elif, path)
      and not pg_temp.takes_back(elif, path),
    'the photo of a task stays'
  );

  -- Whoever is not a member any more, or signed out, stores nothing.
  delete from auth.sessions where id = kaan;
  perform pg_temp.expect(
    not pg_temp.stores(kaan, 'documents', yacht || '/late.pdf'),
    'a closed session stores a file'
  );
  update public.yacht_crew_memberships
  set status = 'inactive'
  where yacht_id = yacht and crew_profile_id = pg_temp.profile_of(elif);
  perform pg_temp.expect(
    not pg_temp.stores(
      elif, 'task-photos', yacht || '/' || task || '/later.webp'
    ),
    'a former crew member adds a photo'
  );
end;
$$;

rollback;
