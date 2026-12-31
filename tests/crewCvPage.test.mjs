import assert from "node:assert/strict";
import test from "node:test";
import { cvOf, sailor } from "./helpers/crewProfiles.mjs";
import { settle } from "./helpers/device.mjs";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const address = "/api/crew/profile/cv";
const cv = cvOf(sailor);

/**
 * The page around the CV; `part(name)` is what it has given to a part of it.
 * `makePdf` is what happens instead of drawing the PDF.
 */
function page({ photos = [], language = "en", makePdf = async () => {} } = {}) {
  const { react, show } = stage();
  const said = [];
  const pdfs = [];
  const { CvPage } = loadModule("app/[lang]/profile/cv/CvPage.tsx", {
    react,
    "next/link": { __esModule: true, default: "a", useLinkStatus: () => ({}) },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language }),
    },
    "app/lib/memberApi.ts": {
      useMemberData: () => ({ data: { cv: { ...cv, photos } }, error: null }),
    },
    "app/lib/browserErrors.ts": {
      noteBrowserError: (error) => said.push(error.message),
    },
    "app/lib/feedback.ts": { notify: { error: (text) => said.push(text) } },
    "app/[lang]/profile/cv/cvPdf.ts": {
      saveCvPdf: async (...given) => {
        pdfs.push(given);
        await makePdf();
      },
    },
  });
  // The bar above an opened CV and the CV itself are a part of their own.
  const outer = show(() => CvPage());
  const named = (list, name) =>
    list.find(({ type }) => (type.name || type) === name);
  const opened = named(partsOf(outer.now), "OpenedCv");
  const inner = show(() => opened.type(opened.props));
  const part = (name) => named(partsOf([outer.now, inner.now]), name)?.props;
  return Object.assign(part, { said, pdfs });
}

/** The whole page as its owner sees it, with this answer of the server. */
function drawn(answer, language = "en") {
  const desk = drawing({
    language,
    account: signedIn("crew"),
    answers: answer ? { [address]: answer } : {},
  });
  const html = desk.draw("app/[lang]/profile/cv/CvPage.tsx", "CvPage");
  return { html, text: readable(html), requested: desk.requested };
}

test("the own CV stands on a page, with the way back to the profile", () => {
  const { html, text, requested } = drawn({ cv }, "tr");
  assert.deepEqual(requested, [address]);
  assert.match(text, /Mert Işık Gemici/);
  assert.ok(links(html).some(([, href]) => href === "/profile"));
  assert.ok(buttons(html).includes("PDF indir"));
});

test("the chosen photos stand below the CV", () => {
  const photos = ["/api/photos/one", "/api/photos/two"];
  assert.deepEqual(page({ photos })("PhotoGrid").links, photos);
  assert.equal(page()("PhotoGrid"), undefined);
});

test("while the CV is not there, the page says why", () => {
  const waiting = drawn();
  assert.match(waiting.html, /aria-busy="true"/);
  assert.match(waiting.html, /<h1[^>]*>My CV<\/h1>/);

  const { MemberApiError } = drawing();
  const owner = drawn(new MemberApiError("Only crew.", 403, "crew_only"), "tr");
  assert.match(owner.text, /CV, mürettebat ve kaptanlar içindir/);
  assert.ok(links(owner.html).some(([, href]) => href === "/dashboard"));
  const lost = drawn(new MemberApiError("Lost.", 0, "offline"));
  assert.deepEqual(buttons(lost.html), ["Try again"]);
});

test("whoever hands a CV on chooses its language", () => {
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
