import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const requireDependency = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);

const ids = {
  crewUser: "10000000-0000-4000-8000-000000000001",
  crewProfile: "10000000-0000-4000-8000-000000000002",
  member: "20000000-0000-4000-8000-000000000001",
  otherCrew: "30000000-0000-4000-8000-000000000001",
  employer: "40000000-0000-4000-8000-000000000001",
  otherEmployer: "50000000-0000-4000-8000-000000000001",
  admin: "60000000-0000-4000-8000-000000000001",
  partner: "70000000-0000-4000-8000-000000000001",
  ownPost: "80000000-0000-4000-8000-000000000001",
  otherPost: "80000000-0000-4000-8000-000000000002",
  application: "90000000-0000-4000-8000-000000000001",
  withdrawnApplication: "90000000-0000-4000-8000-000000000002",
  teamApplication: "90000000-0000-4000-8000-000000000003",
};
const crewId = "BD-ACCESS";
const crew = { profileId: ids.crewProfile, userId: ids.crewUser };
const secretValues = ["Ada Fixture Deniz", "+90 555 000 11 22", "ada.fixture@example.test", "1990-04-12"];

function loadModule(path, mocks = {}) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file.href)) return cache.get(file.href).exports;
    const compiled = ts.transpileModule(readFileSync(file, "utf8"), {
      fileName: file.pathname,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    const loaded = { exports: {} };
    cache.set(file.href, loaded);
    const requireLocal = (specifier) => {
      if (specifier === "server-only") return {};
      if (Object.hasOwn(mocks, specifier)) return mocks[specifier];
      if (!specifier.startsWith(".")) return requireDependency(specifier);
      const resolved = [new URL(`${specifier}.ts`, file), new URL(`${specifier}.tsx`, file), new URL(specifier, file)]
        .find((candidate) => existsSync(candidate) && !candidate.pathname.endsWith("/"));
      assert.ok(resolved, `Cannot resolve ${specifier} from ${file.pathname}`);
      const relative = resolved.pathname.slice(root.pathname.length);
      if (Object.hasOwn(mocks, relative)) return mocks[relative];
      return load(resolved);
    };
    new Function("require", "module", "exports", compiled)(requireLocal, loaded, loaded.exports);
    return loaded.exports;
  }
  return load(new URL(path, root));
}

function baseTables() {
  return {
    job_applications: [
      { id: ids.application, job_post_id: ids.ownPost, applicant_user_id: ids.crewUser, status: "reviewing" },
    ],
    job_application_team_members: [
      { application_id: ids.application, job_post_id: ids.ownPost, member_user_id: ids.crewUser },
    ],
    job_posts: [
      { id: ids.ownPost, created_by: ids.employer },
      { id: ids.otherPost, created_by: ids.otherEmployer },
    ],
  };
}

function fakeServiceClient({ tables = baseTables(), admins = [ids.admin], publishers = [ids.employer, ids.otherEmployer], failTable = "", blocks = [] } = {}) {
  const calls = [];
  return {
    calls,
    auth: {
      admin: {
        async getUserById(id) {
          calls.push(["admin", id]);
          return { data: { user: { id, app_metadata: admins.includes(id) ? { bluedeck_admin: true } : {} } }, error: null };
        },
      },
    },
    async rpc(name, args) {
      calls.push(["rpc", name, args]);
      if (name === "bluedeck_member_is_out_of_reach") {
        if (failTable === "blocks") return { data: null, error: { message: "fixture failure" } };
        const pair = [args.p_user_id, args.p_other_user_id];
        return { data: blocks.some((block) => pair.every((id) => block.includes(id))), error: null };
      }
      assert.equal(name, "bluedeck_can_manage_job");
      const post = tables.job_posts.find((row) => row.id === args.p_job_post_id);
      return { data: Boolean(post && post.created_by === args.p_actor_user_id && publishers.includes(args.p_actor_user_id)), error: null };
    },
    from(table) {
      const filters = [];
      calls.push(["from", table]);
      const query = {
        select() { return query; },
        eq(field, value) { filters.push((row) => row[field] === value); return query; },
        neq(field, value) { filters.push((row) => row[field] !== value); return query; },
        in(field, values) { filters.push((row) => values.includes(row[field])); return query; },
        limit() { return query; },
        then(resolve, reject) {
          if (table === failTable) return Promise.resolve({ data: null, error: { message: "fixture failure" } }).then(resolve, reject);
          const data = (tables[table] || []).filter((row) => filters.every((filter) => filter(row)));
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

const access = loadModule("app/lib/crewCvAccessServer.ts");
const viewer = (id) => ({ id });
const decide = (viewerValue, options) =>
  access.canViewCrewCv({ serviceClient: fakeServiceClient(options), viewer: viewerValue, crew });

test("no session is sent to account creation", async () => {
  assert.deepEqual(await decide(null), { allowed: false, action: "signup" });
});

test("an ordinary signed-in member is sent to pricing", async () => {
  assert.deepEqual(await decide(viewer(ids.member)), { allowed: false, action: "pricing" });
});

test("another crew member is sent to pricing", async () => {
  assert.deepEqual(await decide(viewer(ids.otherCrew)), { allowed: false, action: "pricing" });
});

test("the CV owner always sees their own portal and CV without further lookups", async () => {
  const serviceClient = fakeServiceClient();
  assert.deepEqual(
    await access.canViewCrewCv({ serviceClient, viewer: viewer(ids.crewUser), crew }),
    { allowed: true, basis: "owner" },
  );
  assert.deepEqual(serviceClient.calls, []);
});

test("an employer whose own job post received the application keeps access", async () => {
  assert.deepEqual(await decide(viewer(ids.employer)), { allowed: true, basis: "job_application" });
});

test("a block between the two closes the CV, also when it cannot be read", async () => {
  for (const pair of [[ids.employer, ids.crewUser], [ids.crewUser, ids.employer]]) {
    assert.deepEqual(await decide(viewer(ids.employer), { blocks: [pair] }), { allowed: false, action: "pricing" });
  }
  assert.deepEqual(await decide(viewer(ids.employer), { blocks: [[ids.employer, ids.otherCrew]] }), {
    allowed: true,
    basis: "job_application",
  });
  assert.deepEqual(await decide(viewer(ids.employer), { failTable: "blocks" }), { allowed: false, action: "unavailable" });
});

test("an employer without publisher authority does not get access through an old post", async () => {
  assert.deepEqual(await decide(viewer(ids.employer), { publishers: [] }), { allowed: false, action: "pricing" });
});

test("another employer is sent to pricing", async () => {
  assert.deepEqual(await decide(viewer(ids.otherEmployer)), { allowed: false, action: "pricing" });
});

test("a withdrawn application no longer opens the CV", async () => {
  const tables = baseTables();
  tables.job_applications = [
    { id: ids.withdrawnApplication, job_post_id: ids.ownPost, applicant_user_id: ids.crewUser, status: "withdrawn" },
  ];
  tables.job_application_team_members = [
    { application_id: ids.withdrawnApplication, job_post_id: ids.ownPost, member_user_id: ids.crewUser },
  ];
  assert.deepEqual(await decide(viewer(ids.employer), { tables }), { allowed: false, action: "pricing" });
});

test("a Team/Couple partner follows the parent application status", async () => {
  const tables = baseTables();
  tables.job_applications = [
    { id: ids.teamApplication, job_post_id: ids.ownPost, applicant_user_id: ids.partner, status: "submitted" },
  ];
  tables.job_application_team_members = [
    { application_id: ids.teamApplication, job_post_id: ids.ownPost, member_user_id: ids.crewUser },
  ];
  assert.deepEqual(await decide(viewer(ids.employer), { tables }), { allowed: true, basis: "job_application" });
  tables.job_applications[0].status = "withdrawn";
  assert.deepEqual(await decide(viewer(ids.employer), { tables }), { allowed: false, action: "pricing" });
});

test("a platform administrator always has access, read fresh from the account", async () => {
  assert.deepEqual(await decide(viewer(ids.admin)), { allowed: true, basis: "administrator" });
  assert.deepEqual(await decide(viewer(ids.admin), { admins: [] }), { allowed: false, action: "pricing" });
});

test("lookup failures fail closed", async () => {
  assert.deepEqual(await decide(viewer(ids.employer), { failTable: "job_applications" }), { allowed: false, action: "unavailable" });
  assert.deepEqual(await decide(viewer(ids.employer), { failTable: "job_posts" }), { allowed: false, action: "unavailable" });
});

// Route: real Bearer verification (employerAccessServer + activeBearerServer)
// with a fake Supabase, so missing, invalid and expired tokens are exercised.
const validTokens = {
  "token-member": ids.member,
  "token-other-crew": ids.otherCrew,
  "token-owner": ids.crewUser,
  "token-employer": ids.employer,
  "token-other-employer": ids.otherEmployer,
  "token-admin": ids.admin,
};

function loadRoute({ tables, listed = true, path = "app/api/crew/[crewId]/cv/route.ts" } = {}) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "fixture-anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-service";
  const service = fakeServiceClient({ tables });
  const storageUrl = `${loadModule("app/lib/supabaseConfig.ts").BLUEDECK_SUPABASE_URL}/storage/v1/object`;
  const supabaseMock = {
    createClient(_url, key) {
      if (key === "fixture-service") {
        return {
          ...service,
          storage: {
            from: (bucket) => ({
              createSignedUrls: async (paths) => ({
                data: paths.map((path) => ({ path, signedUrl: `${storageUrl}/sign/${bucket}/${path}?token=fixture` })),
                error: null,
              }),
            }),
          },
          async rpc(name, args) {
            if (name === "bluedeck_bearer_session_is_live") return { data: true, error: null };
            return service.rpc(name, args);
          },
        };
      }
      return {
        auth: {
          async getUser(token) {
            const id = validTokens[token];
            return id ? { data: { user: { id } }, error: null } : { data: { user: null }, error: { message: "JWT expired" } };
          },
          async getClaims(token) {
            return { data: { claims: { sub: validTokens[token], session_id: "fixture-session" } }, error: null };
          },
        },
      };
    },
  };
  const profile = {
    id: ids.crewProfile,
    user_id: ids.crewUser,
    public_crew_id: crewId,
    full_name: secretValues[0],
    phone: secretValues[1],
    email: secretValues[2],
    date_of_birth: secretValues[3],
  };
  const context = {
    crewId,
    profile,
    listed,
    serviceClient: service,
  };
  const photo = (kind, id) => `${storageUrl}/public/crew-portfolio/${ids.crewProfile}/${kind}-${id}.png`;
  return loadModule(path, {
    "@supabase/supabase-js": supabaseMock,
    "app/lib/activeBearerClaims.ts": {
      activeBearerClaimsAreValid: (claims, userId) => claims.sub === userId,
      isCanonicalUuid: (value) => /^[0-9a-f-]{36}$/.test(value),
    },
    "app/lib/accountProvisioningServer.ts": {
      accountProvisioningIsReady: async () => ({ ready: true, error: null }),
      recoverSignupAccount: async () => ({ ready: true, error: null }),
    },
    "app/lib/findCrewData.ts": {
      loadCrewCvContext: async (requested) => (requested === crewId ? context : null),
      loadCrewCardMediaSource: async (_crew, kind, slot) => photo(kind, slot ?? "main"),
      loadCrewRecordMediaSource: async (_crew, kind, id) => photo(kind, id),
    },
    "app/lib/crewCvDataServer.ts": {
      loadCrewCvDocument: async (_crew, release = { dateOfBirth: false }) => ({
        profile: {
          full_name: profile.full_name,
          phone: profile.phone,
          email: profile.email,
          ...(release.dateOfBirth === true ? { date_of_birth: profile.date_of_birth } : {}),
        },
        documents: [],
        experiences: [],
        references: [],
      }),
      loadCrewPortalGallery: async () => ({ profile: { full_name: profile.full_name }, photos: [] }),
    },
  });
}

async function call(route, { token, view = "cv", id = crewId, header } = {}) {
  const headers = new Headers();
  if (header) headers.set("authorization", header);
  else if (token) headers.set("authorization", `Bearer ${token}`);
  const request = new Request(`https://bluedeck.test/api/crew/${id}/cv?view=${view}`, { headers });
  const response = await route.GET(request, { params: Promise.resolve({ crewId: id }) });
  const text = await response.text();
  return { status: response.status, cache: response.headers.get("cache-control") || "", text, body: JSON.parse(text) };
}

function assertNoPersonalData(result) {
  for (const value of secretValues) assert.equal(result.text.includes(value), false, `leaked ${value}`);
}

test("route: no session, invalid and expired tokens get 401 signup without personal data", async () => {
  const route = loadRoute();
  for (const options of [{}, { token: "not-a-real-token" }, { token: "expired-token" }, { header: "Basic abc" }]) {
    const result = await call(route, options);
    assert.equal(result.status, 401);
    assert.equal(result.body.access, "signup");
    assert.match(result.cache, /no-store/);
    assertNoPersonalData(result);
  }
});

test("route: members, other crew and other employers get 403 pricing without personal data", async () => {
  const route = loadRoute();
  for (const token of ["token-member", "token-other-crew", "token-other-employer"]) {
    for (const view of ["access", "cv", "gallery"]) {
      const result = await call(route, { token, view });
      assert.equal(result.status, 403, `${token} ${view}`);
      assert.equal(result.body.access, "pricing");
      assert.match(result.cache, /no-store/);
      assertNoPersonalData(result);
    }
  }
});

test("route: owner, applicant's employer and administrator receive the CV privately", async () => {
  const route = loadRoute();
  for (const token of ["token-owner", "token-employer", "token-admin"]) {
    const result = await call(route, { token });
    assert.equal(result.status, 200, token);
    assert.equal(result.body.data.profile.full_name, secretValues[0]);
    assert.match(result.cache, /private, no-store/);
    const probe = await call(route, { token, view: "access" });
    assert.deepEqual(probe.body, { ok: true, access: "allowed" });
  }
});

test("route: withdrawn application turns the employer away", async () => {
  const tables = baseTables();
  tables.job_applications[0].status = "withdrawn";
  const result = await call(loadRoute({ tables }), { token: "token-employer" });
  assert.equal(result.status, 403);
  assertNoPersonalData(result);
});

test("route: a member who chose Not available still opens their own CV, and so does the employer they applied to", async () => {
  const route = loadRoute({ listed: false });
  for (const token of ["token-owner", "token-employer", "token-admin"]) {
    for (const view of ["access", "cv", "gallery"]) {
      assert.equal((await call(route, { token, view })).status, 200, `${token} ${view}`);
    }
  }
});

test("route: everyone else is told that a hidden member does not exist", async () => {
  const route = loadRoute({ listed: false });
  for (const token of ["token-member", "token-other-crew", "token-other-employer"]) {
    const hidden = await call(route, { token });
    const missing = await call(route, { token, id: "BD-MISSING" });
    assert.equal(hidden.status, 404, token);
    assert.equal(hidden.text, missing.text, "a hidden member must look exactly like an unknown one");
    assertNoPersonalData(hidden);
  }
});

test("route: unknown crew and bad views reveal nothing", async () => {
  const route = loadRoute();
  assert.equal((await call(route, { token: "token-admin", id: "BD-MISSING" })).status, 404);
  assert.equal((await call(route, { token: "token-admin", view: "everything" })).status, 400);
});

test("client: denied answers lead to signup with the Find Crew return path, or to pricing", () => {
  const client = loadModule("app/lib/crewCvClient.ts");
  const signup = client.interpretCrewCvResponse(401, { ok: false, access: "signup" });
  assert.equal(client.crewCvRedirectPath(signup, "BD-12 AB"), "/signup?next=%2Ffind-crew%2FBD-12%2520AB");
  assert.equal(new URLSearchParams(client.crewCvRedirectPath(signup, crewId).split("?")[1]).get("next"), `/find-crew/${crewId}`);
  const pricing = client.interpretCrewCvResponse(403, { ok: false, access: "pricing" });
  assert.equal(client.crewCvRedirectPath(pricing, crewId), "/pricing");
  assert.equal(client.crewCvRedirectPath(client.interpretCrewCvResponse(503, {}), crewId), "");
  assert.equal(client.isPrivateCrewCvMediaUrl("/api/find-crew/BD-1/media?kind=experience&id=90000000-0000-4000-8000-000000000001"), true);
  // The avatar of a hidden member needs the session as well.
  assert.equal(client.isPrivateCrewCvMediaUrl("/api/find-crew/BD-1/media?kind=avatar"), true);
  assert.equal(client.isPrivateCrewCvMediaUrl("/api/find-crew/BD-1/media?kind=avatar&id=1"), false);
  assert.equal(client.isPrivateCrewCvMediaUrl("https://other.example/api/find-crew/BD-1/media?kind=avatar"), false);
});

const mediaPath = "app/api/find-crew/[crewId]/media/route.ts";
const onePixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function photoStatus(route, { token, query, id = crewId }) {
  const headers = new Headers(token ? { authorization: `Bearer ${token}` } : {});
  const request = new Request(`https://bluedeck.test/api/find-crew/${id}/media?${query}`, { headers });
  return (await route.GET(request, { params: Promise.resolve({ crewId: id }) })).status;
}

test("photos: a listed member's card photos are public, the CV photos follow the CV rule", async (context) => {
  context.mock.method(globalThis, "fetch", async () => new Response(onePixelPng, { headers: { "Content-Type": "image/png" } }));
  const route = loadRoute({ path: mediaPath });
  for (const query of ["kind=avatar", "kind=gallery&slot=0"]) {
    assert.equal(await photoStatus(route, { query }), 200, query);
  }
  for (const kind of ["experience", "portfolio"]) {
    const query = `kind=${kind}&id=${ids.application}`;
    assert.equal(await photoStatus(route, { query }), 401);
    assert.equal(await photoStatus(route, { query, token: "token-member" }), 403);
    for (const token of ["token-owner", "token-employer", "token-admin"]) {
      assert.equal(await photoStatus(route, { query, token }), 200, `${kind} ${token}`);
    }
  }
});

test("photos: a hidden member's photos open only for the people who may open the CV", async (context) => {
  context.mock.method(globalThis, "fetch", async () => new Response(onePixelPng, { headers: { "Content-Type": "image/png" } }));
  const route = loadRoute({ path: mediaPath, listed: false });
  for (const query of ["kind=avatar", "kind=gallery&slot=0", `kind=portfolio&id=${ids.application}`]) {
    for (const token of [undefined, "token-member", "token-other-employer"]) {
      assert.equal(await photoStatus(route, { query, token }), 404, `${query} ${token}`);
    }
    for (const token of ["token-owner", "token-employer", "token-admin"]) {
      assert.equal(await photoStatus(route, { query, token }), 200, `${query} ${token}`);
    }
  }
});

test("CV and portal pages send an HTML shell, never crew data or names in metadata", () => {
  for (const path of ["app/[lang]/crew/[crewId]/page.tsx", "app/[lang]/crew/[crewId]/gallery/page.tsx"]) {
    const page = readFileSync(new URL(path, root), "utf8");
    assert.match(page, /generateMetadata = memberPage\(\{/);
    assert.doesNotMatch(page, /loadEligiblePublicCrewContext|serviceClient|full_name/);
  }
});

test("date of birth is released only to the owner and administrators", () => {
  assert.equal(access.crewCvReleasesDateOfBirth({ allowed: true, basis: "owner" }), true);
  assert.equal(access.crewCvReleasesDateOfBirth({ allowed: true, basis: "administrator" }), true);
  assert.equal(access.crewCvReleasesDateOfBirth({ allowed: true, basis: "job_application" }), false);
  assert.equal(access.crewCvReleasesDateOfBirth({ allowed: true, basis: "paid_membership" }), false);
  assert.equal(access.crewCvReleasesDateOfBirth({ allowed: true }), false);
  assert.equal(access.crewCvReleasesDateOfBirth({ allowed: false, action: "pricing" }), false);
});

test("route: owner and administrator receive the date of birth, the applicant's employer never does", async () => {
  const route = loadRoute();
  for (const token of ["token-owner", "token-admin"]) {
    const result = await call(route, { token });
    assert.equal(result.status, 200);
    assert.equal(result.body.data.profile.date_of_birth, secretValues[3], token);
  }
  for (const view of ["cv", "gallery", "access"]) {
    const result = await call(route, { token: "token-employer", view });
    assert.equal(result.status, 200);
    assert.equal(result.text.includes(secretValues[3]), false, view);
    if (view === "cv") {
      assert.equal(result.body.data.profile.full_name, secretValues[0]);
      assert.equal(Object.hasOwn(result.body.data.profile, "date_of_birth"), false);
    }
  }
});

test("pricing lists full CV access without the date of birth in EN and TR", () => {
  const pricing = readFileSync(new URL("app/[lang]/pricing/page.tsx", root), "utf8");
  assert.match(pricing, /"The complete Crew CV with full name and personal details",/);
  assert.match(pricing, /"Tam ad ve kişisel bilgilerle eksiksiz Crew CV",/);
  assert.doesNotMatch(pricing, /date of birth|doğum tarihi/i);
});
