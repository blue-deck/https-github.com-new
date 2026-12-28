import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { fakeDatabase, loadModule } from "./helpers/loadModule.mjs";

const jobId = "20000000-0000-4000-8000-000000000002";
const applicationId = "30000000-0000-4000-8000-000000000003";
const memberId = "40000000-0000-4000-8000-000000000004";
const applicant = "50000000-0000-4000-8000-000000000005";
const profileId = "60000000-0000-4000-8000-000000000006";

const { buildEmployerApplicationMediaUrlWithSecret, ...media } = loadModule(
  "app/lib/jobApplicationMediaPrimitives.ts",
);
const settings = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  JOB_APPLICATION_MEDIA_SIGNING_SECRET: "a secret of the site, long enough",
};
const photo = await sharp({
  create: { width: 40, height: 40, channels: 3, background: "navy" },
})
  .jpeg()
  .toBuffer();

/** What was kept of the applicant when they applied. */
const kept = (name, more = {}) => ({
  media_snapshot: { avatar_source: `${profileId}/${name}.jpg`, gallery: [] },
  captured_at: "2026-12-01T10:00:00+00:00",
  expires_at: "2099-01-01T00:00:00Z",
  purged_at: null,
  ...more,
});

/** The address of a photo, as a captain finds it in an application. */
async function show(
  t,
  {
    name = "avatar",
    status = "submitted",
    member = kept("avatar"),
    snapshot,
    fail,
    storage = async () =>
      new Response(photo, { headers: { "content-type": "image/jpeg" } }),
    change = (address) => address,
  } = {},
) {
  const before = Object.keys(settings).map((key) => [key, process.env[key]]);
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [key, value] of before) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(console, "error", () => {});
  const asked = [];
  t.mock.method(globalThis, "fetch", async (address) => {
    asked.push(new URL(address));
    return storage();
  });
  const database = fakeDatabase(
    {
      job_applications: [{ id: applicationId, job_post_id: jobId, status }],
      job_application_team_members: [
        {
          id: memberId,
          application_id: applicationId,
          job_post_id: jobId,
          member_user_id: applicant,
          crew_profile_id: profileId,
          is_primary: true,
          ...member,
        },
      ],
      job_application_snapshots: snapshot
        ? [{ application_id: applicationId, ...snapshot }]
        : [],
    },
    { fail },
  );
  database.storage.from = (bucket) => ({
    createSignedUrls: async (paths) => ({
      data: paths.map((path) => ({
        path,
        signedUrl: `https://example.supabase.co/storage/v1/object/sign/${bucket}/${path}?token=x`,
      })),
      error: null,
    }),
  });
  const noted = [];
  const { GET } = loadModule(
    "app/api/employer/job-posts/[id]/applications/[applicationId]/media/route.ts",
    {
      "@supabase/supabase-js": { createClient: () => database },
      "app/lib/siteErrorStore.ts": {
        saveSiteError: async (side, { place, message }) =>
          noted.push(`${place}: ${message}`),
      },
    },
  );
  const address = buildEmployerApplicationMediaUrlWithSecret(
    {
      jobPostId: jobId,
      applicationId,
      memberId,
      kind: "avatar",
      revision: media.employerApplicationMediaRevision(
        member.captured_at,
        `${profileId}/${name}.jpg`,
      ),
    },
    settings.JOB_APPLICATION_MEDIA_SIGNING_SECRET,
  );
  const response = await GET(
    new Request(change(`https://www.bluedeck.app${address}`)),
    { params: Promise.resolve({ id: jobId, applicationId }) },
  );
  return {
    status: response.status,
    type: response.headers.get("content-type"),
    cache: response.headers.get("cache-control"),
    asked: asked.map(({ pathname }) => pathname.split("/").pop()),
    path: asked[0]?.pathname,
    noted,
  };
}

test("a captain sees the photo that came with the application", async (t) => {
  const shown = await show(t);
  assert.deepEqual([shown.status, shown.type], [200, "image/jpeg"]);
  assert.match(shown.cache, /private, no-store/);
  // A small version is enough for a list.
  assert.match(shown.path, /\/storage\/v1\/render\/image\/sign\//);
  assert.deepEqual(shown.noted, []);
});

test("an older copy is shown only where there is no newer one", async (t) => {
  const newer = await show(t, { name: "newer", snapshot: kept("newer") });
  assert.deepEqual([newer.status, newer.asked], [200, ["newer.jpg"]]);
  const outdated = await show(t, { snapshot: kept("newer") });
  assert.deepEqual([outdated.status, outdated.asked], [404, []]);

  // Without an answer nobody knows, so the older one stays hidden.
  const unknown = await show(t, { fail: { job_application_snapshots: "XX" } });
  assert.deepEqual([unknown.status, unknown.asked], [404, []]);
  assert.deepEqual(unknown.noted, ["applications: photo_not_found_out (XX)"]);
});

test("nobody else sees it, and nobody sees it for good", async (t) => {
  for (const options of [
    { status: "withdrawn" },
    { member: kept("avatar", { expires_at: "2026-01-01T00:00:00Z" }) },
    { member: kept("avatar", { purged_at: "2026-12-02T00:00:00Z" }) },
    // A photo of somebody else in the copy.
    { name: "x", member: kept(`../${jobId}/x`) },
    { change: (address) => address.replace(memberId, jobId) },
    { change: (address) => address.replace(/token=[^&]+/, "token=x") },
  ]) {
    const hidden = await show(t, options);
    assert.deepEqual([hidden.status, hidden.asked], [404, []]);
    assert.deepEqual(hidden.noted, []);
  }
});

test("a storage that does not answer is written down", async (t) => {
  const refused = await show(t, {
    storage: async () => new Response("", { status: 503 }),
  });
  assert.equal(refused.status, 502);
  assert.deepEqual(refused.noted, ["applications: photo_not_delivered (503)"]);
  const silent = await show(t, {
    storage: async () => {
      throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
    },
  });
  assert.equal(silent.status, 502);
  assert.deepEqual(silent.noted, [
    "applications: photo_not_delivered (ECONNRESET)",
  ]);
});
