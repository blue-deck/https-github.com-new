import assert from "node:assert/strict";
import test from "node:test";
import { cvOf, sailor } from "./helpers/crewProfiles.mjs";
import { settle } from "./helpers/device.mjs";
import { signedIn } from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const crewId = "3A77719F";
const address = `/api/crew/${crewId}/cv?view=cv`;
const cv = cvOf(sailor);

/** The CV as somebody opens it; `answer` is what the server says. */
function opened(who, answer = async () => ({ cv })) {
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

test("for a visitor nothing is asked, and the page counts as a member's", async () => {
  const { asked, led } = opened("");
  await settle();
  assert.deepEqual([asked, led], [[], []]);
  const { isMemberPage } = loadModule("app/lib/memberPages.ts", {});
  assert.equal(isMemberPage(`/crew/${crewId}`), true);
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
    return { cv };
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
});

test("an answer that comes after leaving changes nothing", async () => {
  let answer;
  const world = opened("mert", () => new Promise((done) => (answer = done)));
  world.page.leave();
  answer({ cv });
  await settle();
  assert.equal(world.page.now.cv, undefined);
});

/**
 * The page around the CV; `part(name)` is what it has given to a part of it.
 * `makePdf` is what happens instead of drawing the PDF.
 */
function page({
  from = "",
  account,
  photos = [],
  language = "en",
  state,
  makePdf = async () => {},
} = {}) {
  const { react, show } = stage();
  const said = [];
  const pdfs = [];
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
    "app/lib/browserErrors.ts": {
      noteBrowserError: (error) => said.push(error.message),
    },
    "app/lib/feedback.ts": { notify: { error: (text) => said.push(text) } },
    "app/[lang]/crew/[crewId]/useCrewCv.ts": {
      useCrewCv: () => state || { cv: { ...cv, photos } },
    },
    "app/[lang]/crew/[crewId]/cvPdf.ts": {
      saveCvPdf: async (...given) => {
        pdfs.push(given);
        await makePdf();
      },
    },
  });
  // The bar above an opened CV and the CV itself are a part of their own.
  const outer = show(() => CrewCvPage({ crewId }));
  const named = (list, name) =>
    list.find(({ type }) => (type.name || type) === name);
  const opened = named(partsOf(outer.now), "OpenedCv");
  const inner = opened && show(() => opened.type(opened.props));
  const part = (name) => named(partsOf([outer.now, inner?.now]), name)?.props;
  return Object.assign(part, { said, pdfs });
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
  assert.equal(lost("CvSheet"), undefined);
});

test("whoever sends a CV on chooses its language", () => {
  const view = page({ language: "tr" });
  const { options, value, onChange } = view("Segments");
  assert.deepEqual(
    options.map(({ label, lang }) => [label, lang]),
    [
      ["English", "en"],
      ["Türkçe", "tr"],
    ],
  );
  assert.equal(value, "tr");
  assert.equal(view("CvSheet").content.position, "Gemici");
  onChange("en");
  assert.equal(view("CvSheet").content.position, "Deckhand");
  assert.equal(view("CvSheet").language, "en");
  // Only the CV changes, not the page around it.
  assert.equal(view("Button").children, "PDF indir");
});

test("the PDF is made in the language of the CV", async () => {
  let ready;
  const view = page({ makePdf: () => new Promise((done) => (ready = done)) });
  view("Segments").onChange("tr");
  view("Button").onClick();
  assert.equal(view("Button").pending, true);
  await settle();
  const [[given, language]] = view.pdfs;
  assert.deepEqual([given.name, language], ["Mert Işık", "tr"]);
  ready();
  await settle();
  assert.equal(view("Button").pending, false);
  assert.deepEqual(view.said, []);
});

test("a PDF that cannot be made is said and noted", async () => {
  const view = page({
    makePdf: async () => {
      throw new Error("no font");
    },
  });
  view("Button").onClick();
  await settle();
  assert.equal(view("Button").pending, false);
  assert.deepEqual(view.said, [
    "no font",
    "The PDF could not be made. Check your connection and try again.",
  ]);
});
