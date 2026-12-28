import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { fakeDatabase, loadModule } from "./helpers/loadModule.mjs";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const requireDependency = createRequire(import.meta.url);

const crewUserId = "10000000-0000-4000-8000-000000000001";
const crewProfileId = "10000000-0000-4000-8000-000000000002";
const viewerId = "20000000-0000-4000-8000-000000000001";

const crewRow = {
  id: crewProfileId,
  user_id: crewUserId,
  public_crew_id: "BDTEST01",
  status: "active",
  full_name: "Ada Fixture Deniz",
  email: "ada@example.invalid",
  phone: "",
  current_position: "Deckhand",
  current_positions: ["Deckhand"],
  seeking_positions: [],
  location: "Bodrum, Türkiye",
  nationality: "Turkish",
  gender: "Female",
  marital_status: "Married",
  date_of_birth: "1990-04-12",
  height_cm: 173,
  weight_kg: 61,
  smoker: "Yes",
  visible_tattoos: "Yes",
  bio: "",
  languages: [],
  personal_skills: [],
  personal_characteristics: [],
  work_preferences: [],
  notes: "",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  _cursor_updated_at: "2026-01-01T00:00:00Z",
  _cursor_id: crewProfileId,
};
const personalValues = ["Married", "173", "61", "Female", "1990-04-12"];

function directory() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  const database = fakeDatabase(
    { crew_profiles: [{ ...crewRow }] },
    {
      onRpc: (name) =>
        name === "bluedeck_public_crew_page"
          ? { data: { rows: [{ ...crewRow }], has_more: false }, error: null }
          : { data: [], error: null },
    },
  );
  return loadModule("app/lib/findCrewData.ts", {
    "@supabase/supabase-js": { createClient: () => database },
  });
}

const search = loadModule("app/lib/crewSearch.ts");

test("the public directory never carries personal details", async () => {
  const page = await directory().listDiscoverableCrewPage();
  assert.equal(page.total, 1);
  const visible = JSON.stringify(page);
  for (const value of personalValues) {
    assert.equal(visible.includes(value), false, value);
  }
  assert.equal("maritalStatuses" in page.facets, false);
});

test("filtering by a personal detail needs the caller's explicit permission", async () => {
  for (const [key, value] of [
    ["gender", "Female"],
    ["maritalStatus", "Married"],
    ["smoker", "Yes"],
    ["visibleTattoos", "Yes"],
  ]) {
    const filters = { ...search.defaultCrewSearchFilters, [key]: value };
    assert.equal(search.hasPersonalCrewFilters(filters), true, key);
    assert.deepEqual(
      search.withoutPersonalCrewFilters(filters),
      search.defaultCrewSearchFilters,
      key,
    );
    await assert.rejects(
      directory().listDiscoverableCrewPage("", filters),
      /find_crew_personal_filters_denied/,
      key,
    );
    const allowed = await directory().listDiscoverableCrewPage("", filters, {
      personalFilters: true,
    });
    assert.equal(allowed.total, 1, key);
  }
});

function memberMocks({ signedIn = true, role = "crew", admin = false } = {}) {
  return {
    "app/lib/memberRequestServer.ts": {
      apiFailure: (error, status, code) =>
        Response.json({ ok: false, error, code }, { status }),
      memberRateLimit: () => null,
      authenticateMember: async () =>
        signedIn
          ? {
              user: {
                id: viewerId,
                app_metadata: admin ? { bluedeck_admin: true } : {},
              },
              service: {
                rpc: async () => ({
                  data: { crew: [], jobs: [] },
                  error: null,
                }),
              },
            }
          : {
              response: Response.json(
                { ok: false, code: "login_required" },
                { status: 401 },
              ),
            },
    },
    "app/lib/marketplaceEntitlementsServer.ts": {
      loadOrEnsureMarketplaceEntitlement: async () =>
        role === "unknown"
          ? { ok: false, error: {}, schemaUnavailable: false }
          : { ok: true, entitlement: { canPostJobs: role !== "crew" } },
    },
  };
}

test("the directory address refuses personal filters to visitors and crew", async () => {
  const requested = [];
  const status = async (query, viewer) => {
    const { GET } = loadModule("app/api/find-crew/route.ts", {
      ...memberMocks(viewer),
      "next/server": { NextResponse: { json: Response.json } },
      "app/lib/findCrewData.ts": {
        listDiscoverableCrewPage: async (_cursor, _filters, options) => {
          requested.push(options.personalFilters);
          return { profiles: [], nextCursor: null, hasMore: false, total: 0 };
        },
      },
    });
    const url = new URL(`https://www.bluedeck.app/api/find-crew${query}`);
    return (await GET({ nextUrl: url, headers: new Headers() })).status;
  };

  assert.equal(await status("", { signedIn: false }), 200);
  assert.equal(await status("?gender=Female", { signedIn: false }), 401);
  assert.equal(await status("?gender=Female", { role: "crew" }), 403);
  assert.equal(await status("?gender=Female", { role: "unknown" }), 503);
  assert.deepEqual(requested, [false]);
  assert.equal(await status("?gender=Female", { role: "captain" }), 200);
  assert.equal(await status("?smoker=No", { role: "crew", admin: true }), 200);
  assert.deepEqual(requested, [false, true, true]);
});

test("people who blocked each other do not meet in the crew list", async () => {
  const total = async (hiddenPeople) =>
    (
      await directory().listDiscoverableCrewPage("", undefined, {
        hiddenPeople,
      })
    ).total;
  assert.equal(await total(), 1);
  assert.equal(await total(new Set([viewerId])), 1);
  assert.equal(await total(new Set([crewUserId])), 0);
});

test("the lists ask about blocks only for a member who is signed in", async (t) => {
  t.mock.method(console, "error", () => {});
  const ask = async (path, { blocks, ...viewer } = {}) => {
    const asked = [];
    const mocks = memberMocks(viewer);
    const members = mocks["app/lib/memberRequestServer.ts"];
    const { GET } = loadModule(`app/api/${path}/route.ts`, {
      ...mocks,
      "app/lib/memberRequestServer.ts": {
        ...members,
        authenticateMember: async () => {
          const member = await members.authenticateMember();
          return "response" in member
            ? member
            : {
                ...member,
                service: {
                  rpc: async (name, args) => (asked.push([name, args]), blocks),
                },
              };
        },
      },
      "next/server": { NextResponse: { json: Response.json } },
      "app/lib/findCrewData.ts": {
        listDiscoverableCrewPage: async (_cursor, _filters, options) => ({
          hidden: [...(options.hiddenPeople || [])],
        }),
      },
      "app/lib/publicJobSearchServer.ts": {
        searchPublicJobs: async (_filters, _cursor, isHidden) => ({
          ok: true,
          jobs: [
            ["a post", crewUserId],
            ["a post", crewProfileId],
            // This member knows already whose post it is.
            ["a known post", crewProfileId],
          ].filter(([post, employer]) => isHidden?.(post, employer)),
        }),
      },
    });
    const response = await GET({
      nextUrl: new URL(`https://www.bluedeck.app/api/${path}`),
      headers: new Headers(
        "signedIn" in viewer ? { Authorization: "Bearer token" } : {},
      ),
    });
    const { hidden, jobs } = await response.json();
    return [response.status, hidden || jobs, asked];
  };
  const blocks = {
    data: {
      crew: [crewUserId],
      employers: [crewProfileId],
      exceptJobs: ["a known post"],
    },
    error: null,
  };
  const question = [["bluedeck_people_to_hide", { p_user_id: viewerId }]];
  for (const [path, hidden] of [
    ["find-crew", crewUserId],
    ["jobs", ["a post", crewProfileId]],
  ]) {
    assert.deepEqual(await ask(path), [200, [], []], path);
    // A session that has just ended still shows the public list.
    assert.deepEqual(await ask(path, { signedIn: false }), [200, [], []]);
    assert.deepEqual(await ask(path, { signedIn: true, blocks }), [
      200,
      [hidden],
      question,
    ]);
    // Better no list than one with somebody who was blocked.
    const [status, list] = await ask(path, {
      signedIn: true,
      blocks: { data: null, error: { code: "PGRST002" } },
    });
    assert.deepEqual([status, list], [503, undefined], path);
  }
});

test("one profile's personal details open for hiring accounts only", async () => {
  const details = { gender: "Female", heightCm: 173 };
  const open = async (viewer, found = details) => {
    let loaded = 0;
    const { GET } = loadModule("app/api/find-crew/[crewId]/details/route.ts", {
      ...memberMocks(viewer),
      "next/server": { NextResponse: { json: Response.json } },
      "app/lib/findCrewData.ts": {
        loadDiscoverableCrewPersonalDetails: async () => {
          loaded += 1;
          return found;
        },
      },
    });
    const response = await GET(new Request("https://www.bluedeck.app/x"), {
      params: Promise.resolve({ crewId: "BDTEST01" }),
    });
    return { status: response.status, loaded, body: await response.json() };
  };

  for (const [viewer, status] of [
    [{ signedIn: false }, 401],
    [{ role: "crew" }, 403],
    [{ role: "unknown" }, 503],
  ]) {
    const result = await open(viewer);
    assert.equal(result.status, status);
    assert.equal(result.loaded, 0);
    assert.equal(JSON.stringify(result.body).includes("Female"), false);
  }
  const captain = await open({ role: "captain" });
  assert.equal(captain.status, 200);
  assert.deepEqual(captain.body.details, details);
  assert.equal((await open({ role: "captain" }, null)).status, 404);
});

test("a sent Team/Couple invite keeps the invited person anonymous", () => {
  const { parseTeamCoupleDashboard } = loadModule("app/lib/teamCouple.ts");
  const person = {
    relationshipId: "11111111-1111-4111-8111-111111111111",
    version: 1,
    publicCrewId: "BDTEST01",
    fullName: "Ada Fixture Deniz",
    currentPosition: "Deckhand",
    accountRole: "captain",
    isAvailable: true,
    invitedAt: "2026-08-11T08:30:00Z",
  };
  const dashboard = parseTeamCoupleDashboard({
    ownCrewId: "BDOWN001",
    members: [],
    incomingInvites: [person],
    outgoingInvites: [person],
  });
  assert.equal(dashboard.incomingInvites[0].fullName, "Ada Fixture Deniz");
  assert.deepEqual(dashboard.outgoingInvites[0], {
    ...person,
    fullName: "Crew ID BDTEST01",
    currentPosition: "",
    accountRole: "crew",
    invitedAt: "2026-08-11T08:30:00.000Z",
  });
});

test("photos lose hidden camera details before other people receive them", async () => {
  const { withoutHiddenPhotoDetails } = loadModule(
    "app/lib/imageMetadataServer.ts",
    { sharp },
  );
  const plain = new Uint8Array(
    await sharp({
      create: { width: 40, height: 20, channels: 3, background: "#205070" },
    })
      .jpeg()
      .toBuffer(),
  );
  assert.equal(await withoutHiddenPhotoDetails(plain), plain);

  const located = new Uint8Array(
    await sharp(plain)
      .withExif({
        IFD0: { Model: "SecretCamera" },
        IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 2/1 0/1" },
      })
      .withMetadata({ orientation: 6 })
      .toBuffer(),
  );
  assert.ok((await sharp(located).metadata()).exif);
  const cleaned = await withoutHiddenPhotoDetails(located);
  const result = await sharp(cleaned).metadata();
  assert.equal(result.exif, undefined);
  assert.equal(result.format, "jpeg");
  // Turned upright before its orientation note was dropped.
  assert.deepEqual([result.width, result.height], [20, 40]);
  await assert.rejects(withoutHiddenPhotoDetails(new Uint8Array(40)));

  for (const route of [
    "app/api/find-crew/[crewId]/media/route.ts",
    "app/api/employer/job-posts/[id]/applications/[applicationId]/media/route.ts",
  ]) {
    assert.match(
      read(route),
      /await withoutHiddenPhotoDetails\(sourceBytes\)[\s\S]*?new Response\(photoBytes,/,
      route,
    );
  }
});

test("a CV claims nothing the crew member did not write", () => {
  const { CrewCvDocument } = loadModule(
    "app/[lang]/crew/[crewId]/CrewCvDocument.tsx",
    {
      "app/components/BlueDeckLogo.tsx": { BlueDeckMark: () => null },
      "app/components/CrewBackLink.tsx": { CrewBackLink: () => null },
      "app/components/CvScaleFrame.tsx": {
        CvScaleFrame: ({ children }) => children,
      },
      "lucide-react": requireDependency("lucide-react"),
    },
  );
  const render = (bio) =>
    renderToStaticMarkup(
      React.createElement(CrewCvDocument, {
        mediaSource: (source) => source,
        cv: {
          profile: { ...crewRow, bio },
          documents: [],
          experiences: [],
          references: [],
        },
      }),
    );
  const empty = render("");
  assert.doesNotMatch(empty, /verified|About Me|looking for a professional/i);
  assert.match(empty, /BlueDeck Crew Profile/);
  assert.match(
    render("Ten years at sea."),
    /About Me[\s\S]*Ten years at sea\./,
  );

  for (const path of [
    "app/[lang]/profile/page.tsx",
    "app/lib/cvPdfDownload.ts",
    "app/[lang]/crew/[crewId]/CrewCvDocument.tsx",
  ]) {
    assert.doesNotMatch(
      read(path),
      /verified (?:crew|profile|yacht|BlueDeck)|I am a \$\{/i,
      path,
    );
  }
});

test("both languages of the legal pages say the same and match the product", () => {
  const privacy = loadModule("app/[lang]/privacy/content.ts").privacyContent;
  const terms = loadModule("app/[lang]/terms/content.ts").termsContent;
  const deletion = loadModule(
    "app/[lang]/account-deletion/content.ts",
  ).accountDeletionContent;
  for (const content of [privacy, terms, deletion]) {
    const outline = (language) =>
      content[language].sections.map((section) => [
        section.id,
        section.paragraphs.length,
        section.bullets?.length || 0,
        section.steps?.length || 0,
        section.link?.href,
        Boolean(section.closing),
      ]);
    assert.deepEqual(outline("tr"), outline("en"));
    const texts = JSON.stringify(content);
    assert.doesNotMatch(texts, /Contract Studio|contracts|sözleşmeler/i);
    assert.doesNotMatch(texts, /public Crew CV/i);
  }
});

test("the current legal version is one the database accepts", () => {
  const { privacyPolicyVersion, termsOfUseVersion } = loadModule(
    "app/lib/legalPolicies.ts",
  );
  assert.equal(privacyPolicyVersion, termsOfUseVersion);
  const migrations = readdirSync(
    new URL("../supabase/migrations/", import.meta.url),
  )
    .filter((name) => name >= "20261228090000")
    .map((name) => read(`supabase/migrations/${name}`))
    .join("\n");
  assert.equal(
    privacyPolicyVersion,
    [...migrations.matchAll(/\('(\d{4}-\d{2}-\d{2})', true\)/g)].at(-1)[1],
    "the newest version of private.bluedeck_legal_versions is the one in use",
  );
});
