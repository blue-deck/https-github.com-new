import assert from "node:assert/strict";
import test from "node:test";
import { jobId, jobRow } from "./helpers/jobs.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { publicJobPostFromRow } = loadModule("app/lib/jobPostsServer.ts");
const notFound = () => {
  throw new Error("not found");
};

/** The server's side of a page: what it answers, and what it is called. */
function serverPage(path, mocks) {
  const { default: Page, generateMetadata } = loadModule(path, {
    "next/navigation": { notFound },
    ...mocks,
  });
  const at = (lang, params) => ({
    params: Promise.resolve({ lang, ...params }),
  });
  return {
    open: (params) => Page(at("en", params)),
    called: (lang, params) => generateMetadata(at(lang, params)),
  };
}

const jobPage = (answer) =>
  serverPage("app/[lang]/jobs/[id]/page.tsx", {
    "app/lib/jobPostsServer.ts": { loadPublicJobPost: async () => answer },
    "app/[lang]/jobs/[id]/JobPage.tsx": { JobPage: () => null },
  });

test("a job post that is offline is not found; a fault is a fault", async () => {
  const gone = jobPage({ ok: false, status: 404 });
  await assert.rejects(gone.open({ id: jobId }), /not found/);
  await assert.rejects(gone.called("en", { id: jobId }), /not found/);
  // Search engines would forget a post that they are told does not exist.
  const down = jobPage({ ok: false, status: 503 });
  await assert.rejects(down.open({ id: jobId }), /could not be loaded/);
});

test("a job post is called by its position, in the language of the page", async () => {
  const job = publicJobPostFromRow(
    jobRow({ description: `Summer  season.\n${"Interior work. ".repeat(20)}` }),
  );
  const page = jobPage({ ok: true, job });
  assert.equal((await page.open({ id: jobId })).props.job, job);
  const tr = await page.called("tr", { id: jobId });
  assert.equal(tr.title, "Hostes | Yat iş ilanları | BlueDeck");
  assert.match(tr.description, /^Summer season\. Interior work\..*…$/);
  assert.ok(tr.description.length <= 160);
  assert.deepEqual(tr.alternates, { canonical: `/jobs/${jobId}` });
  const en = await page.called("en", { id: jobId });
  assert.equal(en.title, "Stewardess | Yacht crew jobs | BlueDeck");
});

const crewPage = (profile) =>
  serverPage("app/[lang]/find-crew/[crewId]/page.tsx", {
    "app/lib/findCrewData.ts": { getDiscoverableCrew: async () => profile },
    "app/[lang]/find-crew/[crewId]/PublicCrewProfile.tsx": {
      PublicCrewProfile: () => null,
    },
  });

test("a crew profile is not for search engines and hides the name", async () => {
  await assert.rejects(crewPage(null).open({ crewId: "GONE" }), /not found/);
  assert.deepEqual(await crewPage(null).called("en", { crewId: "GONE" }), {});

  const profile = {
    crewId: "3A77719F",
    displayName: "M•••• I••••",
    currentPosition: "Stewardess",
  };
  const page = crewPage(profile);
  assert.equal(
    (await page.open({ crewId: "3A77719F" })).props.profile,
    profile,
  );
  const tr = await page.called("tr", { crewId: "3A77719F" });
  assert.equal(tr.title, "M•••• I••••, Hostes | BlueDeck");
  assert.deepEqual(tr.robots, { index: false, follow: false });
});
