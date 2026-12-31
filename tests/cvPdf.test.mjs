import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { jsPDF } from "jspdf";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { cvOf, kaan, paper, sailor, work } from "./helpers/crewProfiles.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { picture } from "./helpers/photos.mjs";

const dataUrl = (type, bytes) =>
  `data:image/${type};base64,${bytes.toString("base64")}`;
const jpeg = dataUrl("jpeg", await picture(8, 6).jpeg().toBuffer());
const png = dataUrl("png", await picture(8, 6).png().toBuffer());

/**
 * Makes the PDF of a CV in a browser that knows the letters of every language,
 * and reads it again. `photo` is what the server answers for a photo.
 */
async function pdfOf(t, cv, { language = "en", photo = 200 } = {}) {
  const drawn = [];
  const canvas = {
    nodeType: 1,
    nodeName: "CANVAS",
    width: 0,
    height: 0,
    toDataURL: (type) => (type === "image/jpeg" ? jpeg : png),
    getContext: () => ({
      canvas,
      fillRect() {},
      drawImage() {},
      measureText: (text) => ({ width: text.length * 30 }),
      fillText: (text) => drawn.push(text),
    }),
  };
  const { document, createImageBitmap } = globalThis;
  globalThis.document = { createElement: () => canvas };
  globalThis.createImageBitmap = async () => ({
    width: 80,
    height: 60,
    close() {},
  });
  t.after(() => Object.assign(globalThis, { document, createImageBitmap }));
  t.mock.method(globalThis, "fetch", async (source) => {
    if (source.startsWith("/fonts/")) {
      const file = new URL(`../public${source}`, import.meta.url);
      return new Response(await readFile(file));
    }
    const status = source.startsWith("/api/photos/") ? photo : 200;
    return new Response("picture", { status });
  });

  const saved = [];
  const { saveCvPdf } = loadModule("app/[lang]/profile/cv/cvPdf.ts", {
    jspdf: { jsPDF },
    "app/lib/saveFile.ts": { saveFile: (...file) => saved.push(file) },
  });
  await saveCvPdf(cv, language);
  const [[file, name]] = saved;
  const pdf = await getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    verbosity: 0,
  }).promise;
  const pages = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number);
    const { items } = await page.getTextContent();
    const words = items.filter(({ str }) => str.trim());
    pages.push({
      text: words.map(({ str }) => str).join(" "),
      words: words.map(({ str, transform, width }) => ({
        text: str,
        left: transform[4],
        right: transform[4] + width,
        // From the lower edge of the page.
        bottom: transform[5],
      })),
      links: (await page.getAnnotations()).map(({ url }) => url),
    });
  }
  const { info } = await pdf.getMetadata();
  return { name, pages, info, drawn };
}

const complete = cvOf(sailor, {
  certificates: [paper(), paper({ name: "STCW", neverExpires: true })],
  photos: ["/api/photos/deck", "/api/photos/tender", "/api/photos/sails"],
});

test("a CV becomes a PDF that can be read, searched and tapped", async (t) => {
  const { name, pages, info } = await pdfOf(t, complete);
  assert.equal(name, "Mert Işık CV.pdf");
  assert.deepEqual(
    [info.Title, info.Author],
    ["Mert Işık – Deckhand", "Mert Işık"],
  );
  // The photos have a page of their own when they do not fit below the rest.
  assert.equal(pages.length, 2);
  assert.match(pages[1].text, /^Photos /);
  const [{ text, links }] = pages;
  for (const part of [
    "Mert Işık",
    "+90 532 111 22 33",
    "Bodrum",
    "Four seasons on deck.",
    "I like a tidy yacht.",
    "S/Y Rüzgâr",
    "Apr 2022 – Oct 2025",
    "Varnish, tenders and guests.",
    "Reference: Kaan Demir, Captain",
    "Otel Deniz",
    "References on request.",
    "Passport",
    "Valid until 1 May 2031",
    "Does not expire",
    "178 cm",
    "Fluent",
    "bluedeck.app · Crew ID 3A77719F",
    "1 / 2",
  ]) {
    assert.ok(text.includes(part), `${part} is missing in: ${text}`);
  }
  assert.ok(links.includes("tel:+905321112233"));
  assert.ok(links.includes("mailto:mert@example.invalid"));
  // Nothing in it leads back to BlueDeck: whoever has the PDF has the CV.
  assert.ok(!links.some((link) => link.includes("bluedeck.app")));
});

test("the PDF is in the language that was chosen", async (t) => {
  const { pages } = await pdfOf(t, complete, { language: "tr" });
  for (const part of [
    "Gemici",
    "Hakkımda",
    "Yat deneyimi",
    "Nis 2022 – Eki 2025",
    "Referans istendiğinde verilir.",
    "Geçerlilik: 1 May 2031",
    "Türkçe",
    "İdari işler",
  ]) {
    assert.ok(pages[0].text.includes(part), `${part}: ${pages[0].text}`);
  }
});

test("a long CV goes on over the next pages and never off them", async (t) => {
  const story = "Varnish, tenders, guests and a great many night watches. ";
  const { pages, info } = await pdfOf(
    t,
    cvOf(sailor, {
      name: "Maximiliana-Alexandrina Wolfeschlegelsteinhausenbergerdorff",
      about: story.repeat(10),
      experiences: Array.from({ length: 14 }, (_, index) =>
        work({
          id: String(index),
          name: `M/Y Number ${index + 1}`,
          duties: story.repeat(10),
          photo: index % 2 ? "/api/photos/yacht" : "",
          references: [
            { ...kaan, email: `${"captain".repeat(12)}@example.invalid` },
          ],
        }),
      ),
      certificates: Array.from({ length: 15 }, (_, index) =>
        paper({ id: String(index), name: `Certificate ${index + 1}` }),
      ),
    }),
  );
  assert.ok(info.Title.startsWith("Maximiliana"));
  assert.ok(pages.length > 3, `${pages.length} pages`);
  const whole = pages.map(({ text }) => text).join(" ");
  for (let index = 1; index <= 14; index++) {
    assert.ok(whole.includes(`M/Y Number ${index} `), `yacht ${index}`);
  }
  assert.ok(whole.includes("Certificate 15"));

  const titles = ["Yacht experience", "Documents", "About me", "Languages"];
  pages.forEach(({ words, text }, index) => {
    assert.ok(text.includes(`${index + 1} / ${pages.length}`));
    for (const { text: word, left, right, bottom } of words) {
      assert.ok(left > 30 && right < 595.28 - 30, `${word}: ${left}–${right}`);
      assert.ok(bottom > 20 && bottom < 841.89 - 30, `${word}: ${bottom}`);
    }
    // Below a title there is always something that belongs to it.
    for (const title of words.filter((word) => titles.includes(word.text))) {
      assert.ok(
        words.some(
          ({ bottom, left }) =>
            bottom > 45 &&
            bottom < title.bottom - 5 &&
            Math.abs(left - title.left) < 60,
        ),
        `${title.text} on page ${index + 1}`,
      );
    }
  });
});

test("a name in letters the font does not know is drawn", async (t) => {
  const { pages, drawn } = await pdfOf(
    t,
    cvOf({ ...sailor, name: "محمد", about: "Ahoy ⚓ from Bodrum." }),
  );
  assert.ok(drawn.includes("محمد"));
  assert.ok(drawn.includes("Ahoy ⚓ from Bodrum."));
  // Everything else stays text.
  assert.ok(pages[0].text.includes("S/Y Rüzgâr"));
  assert.ok(!drawn.some((line) => line.includes("Deckhand")));
});

test("a photo that is gone is left out, an outage is not hidden", async (t) => {
  const { pages } = await pdfOf(t, complete, { photo: 404 });
  assert.equal(pages.length, 1);
  assert.ok(!pages[0].text.includes("Photos"));
  await assert.rejects(pdfOf(t, complete, { photo: 503 }), /503/);
});
