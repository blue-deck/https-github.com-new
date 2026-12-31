import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { pageExists } from "./helpers/pages.mjs";

function features({ language = "tr", account } = {}) {
  const pictures = [];
  const html = drawing({
    language,
    account,
    mocks: {
      "next/image": {
        __esModule: true,
        default: ({ src }) => {
          pictures.push(src);
          return null;
        },
      },
      "app/components/site/SiteFooter.tsx": { SiteFooter: () => null },
    },
  }).draw("app/[lang]/features/FeaturesPage.tsx", "FeaturesPage");
  return { html, pictures, text: readable(html), links: links(html) };
}

test("the page says what BlueDeck does on a yacht, in both languages", () => {
  const turkish = features();
  for (const words of [
    "Yatınızı tek yerden yönetin",
    "Arıza yarım dakikada bildirilir",
    "Bakımlar tarihe ve çalışma saatine göre",
    "Yatta ne var, ne eksik, belli",
    "Seyir defteri, ay ay",
    "Dinlenme saatleri hesap makinesiz",
    "Fişler kaybolmaz",
    "Ekibiniz tek listede",
    "Kendiliğinden yenilenen kontrol listeleri",
    "Hiçbir belgenin süresi gözden kaçmaz",
    "IMO mürettebat listesi dolu gelir",
    "Nasıl başlanır?",
    "Buradaki bilgileri kim görür?",
  ]) {
    assert.ok(turkish.text.includes(words), words);
  }
  const english = features({ language: "en" });
  assert.match(english.html, /<h1>Run your yacht in one place<\/h1>/);
  // Names stay names; nothing else is Turkish on the English page.
  assert.doesNotMatch(english.text.replaceAll(/Can Aydın|Göcek/g, ""), /[ğışİ]/);
  const places = ({ links }) => links.map(([, href]) => href);
  assert.deepEqual(places(english), places(turkish));
  for (const place of places(turkish)) assert.ok(pageExists(place), place);
});

test("what the pictures show is said in words, and nothing in them can be pressed", () => {
  for (const language of ["en", "tr"]) {
    const { html, pictures } = features({ language });
    const labels = [...html.matchAll(/role="img" aria-label="([^"]+)"/g)];
    assert.equal(new Set(labels.map(([, label]) => label)).size, 11);
    assert.deepEqual(buttons(html), []);
    for (const file of pictures) {
      assert.ok(existsSync(new URL(`../public${file}`, import.meta.url)), file);
    }
  }
});

test("everybody begins where they work", () => {
  const begin = (account) =>
    features({ account, language: "en" }).links.filter(
      ([, href]) => !/^\/(support|trust)/.test(href),
    );
  const twice = (link) => [link, link];
  assert.deepEqual(
    begin(),
    twice(["Create account", "/signup?next=%2Fyachts"]),
  );
  for (const role of ["crew", "captain", "owner", "management"]) {
    assert.deepEqual(
      begin(signedIn(role)),
      twice(["Open my yachts", "/yachts"]),
    );
  }
});
