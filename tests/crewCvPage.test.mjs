import assert from "node:assert/strict";
import test from "node:test";
import { settle } from "./helpers/device.mjs";
import { signedIn } from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const crewId = "3A77719F";
const address = `/api/crew/${crewId}/cv?view=cv`;
const cv = {
  profile: { full_name: "Mert Işık" },
  documents: [],
  experiences: [],
  references: [],
  photos: [],
};

/** The CV as somebody opens it; `answer` is what the server says. */
function opened(who, answer = async () => ({ data: cv })) {
  const { react, show } = stage();
  const { MemberApiError } = loadModule("app/lib/memberApi.ts", {
    "app/lib/supabase.ts": { supabase: {} },
  });
  const world = { user: who, asked: [], led: [] };
  const router = { replace: (path) => world.led.push(path) };
  const { useCrewCv } = loadModule("app/[lang]/crew/[crewId]/useCrewCv.ts", {
    react,
    "next/navigation": { useRouter: () => router },
    "app/lib/signedInUser.ts": { useSignedInUser: () => world.user },
    "app/lib/memberApi.ts": {
      askToLogIn: () => world.led.push("log in"),
      memberApi: (path) => {
        world.asked.push(path);
        return answer(MemberApiError);
      },
    },
  });
  return Object.assign(world, { page: show(() => useCrewCv(crewId)) });
}
const refused = (status, code) => async (MemberApiError) => {
  throw new MemberApiError("Refused", status, code);
};

test("the CV is asked for once it is known who is there", async () => {
  const world = opened(null);
  assert.deepEqual([world.asked, world.led], [[], []]);
  world.user = "mert";
  world.page.again();
  assert.equal(world.page.now.cv, undefined);
  await settle();
  assert.equal(world.page.now.cv, cv);
  world.page.again();
  assert.deepEqual([world.asked, world.led], [[address], []]);
});

test("a visitor opens an account first, and nothing is asked for", async () => {
  const { asked, led } = opened("");
  await settle();
  assert.deepEqual(led, [`/signup?next=%2Ffind-crew%2F${crewId}`]);
  assert.deepEqual(asked, []);
});

test("a member without access learns how it opens", async () => {
  const { led, page } = opened("elif", refused(403, "pricing"));
  await settle();
  assert.deepEqual(led, ["/pricing"]);
  assert.equal(page.now.problem, undefined);
});

test("a CV that is gone and a lost connection are told apart", async () => {
  const gone = opened("elif", refused(404, ""));
  await settle();
  assert.equal(gone.page.now.problem, "gone");

  let broken = true;
  const lost = opened("elif", async (MemberApiError) => {
    if (broken) throw new MemberApiError("Lost", 0, "");
    return { data: cv };
  });
  await settle();
  assert.equal(lost.page.now.problem, "lost");
  broken = false;
  lost.page.now.retry();
  assert.equal(lost.page.now.problem, undefined);
  await settle();
  assert.equal(lost.page.now.cv, cv);
  assert.deepEqual(lost.asked, [address, address]);
  assert.deepEqual([...gone.led, ...lost.led], []);
});

test("logging out in another window takes the CV off the screen", async () => {
  const world = opened("mert");
  await settle();
  assert.equal(world.page.now.cv, cv);
  world.user = "";
  world.page.again();
  assert.equal(world.page.now.cv, undefined);
  assert.deepEqual(world.led, ["log in"]);
});

test("an answer that comes after leaving changes nothing", async () => {
  let answer;
  const world = opened("mert", () => new Promise((done) => (answer = done)));
  world.page.leave();
  answer({ data: cv });
  await settle();
  assert.equal(world.page.now.cv, undefined);
});

/** The parts of the page around the CV. */
function page({
  from = "",
  account,
  photos = [],
  language = "en",
  state,
} = {}) {
  const { react, show } = stage();
  const { CrewCvPage } = loadModule("app/[lang]/crew/[crewId]/CrewCvPage.tsx", {
    react,
    "next/link": { __esModule: true, default: "a", useLinkStatus: () => ({}) },
    "next/navigation": {},
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language }),
    },
    "app/lib/accountAccess.ts": { useAccountAccess: () => account || {} },
    "app/lib/crewCvClient.ts": { cvOpenedFrom: () => from },
    "app/lib/memberApi.ts": {},
    "app/[lang]/crew/[crewId]/useCrewCv.ts": {
      useCrewCv: () => state || { cv: { ...cv, photos } },
    },
  });
  const drawn = show(() => CrewCvPage({ crewId }));
  return (name) =>
    partsOf(drawn.now).find(({ type }) => (type.name || type) === name)?.props;
}
const wayBack = (options) => {
  const { href, label } = page(options)("BackLink");
  return [href, label];
};

test("the way back leads to where the CV was opened", () => {
  const application = "/hiring/jobs/1/applications/2";
  assert.deepEqual(wayBack({ from: application }), [
    application,
    "Application",
  ]);
  assert.deepEqual(wayBack({ from: `/find-crew/${crewId}`, language: "tr" }), [
    `/find-crew/${crewId}`,
    "Profil",
  ]);
  // Opened by a link from elsewhere, such as the QR code of a printed CV.
  assert.deepEqual(wayBack(), ["/find-crew", "Find crew"]);
  assert.deepEqual(wayBack({ from: "https://elsewhere.example" }), [
    "/find-crew",
    "Find crew",
  ]);
  const own = signedIn("crew", { crewId: crewId.toLowerCase() });
  assert.deepEqual(wayBack({ account: own, language: "tr" }), [
    "/profile",
    "Profilim",
  ]);
});

test("all photos stand below the CV, with a way there at the top", () => {
  const photos = ["/api/photos/one", "/api/photos/two"];
  const full = page({ photos });
  assert.equal(full("ButtonLink").href, "#photos");
  assert.equal(full("ButtonLink").children, "2 photos");
  assert.deepEqual(full("PhotoGrid").links, photos);
  assert.equal(
    page({ photos: photos.slice(1) })("ButtonLink").children,
    "1 photo",
  );
  const without = page();
  assert.equal(without("ButtonLink"), undefined);
  assert.equal(without("PhotoGrid"), undefined);
});

test("while the CV is not there, the page says why", () => {
  assert.ok(page({ state: {} })("Loading"));
  const gone = page({ state: { problem: "gone" }, language: "tr" });
  assert.equal(gone("EmptyState").title, "Bu CV açılamıyor");
  let again = 0;
  const lost = page({ state: { problem: "lost", retry: () => (again += 1) } });
  lost("ErrorState").onRetry();
  assert.equal(again, 1);
  assert.equal(lost("CrewCvDocument"), undefined);
});
