import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { drawing, links, readable, signedIn } from "./helpers/drawing.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { pageExists } from "./helpers/pages.mjs";

const article = {
  slug: "first-week-onboard",
  categoryId: "onboard-life",
  category: "Teknede yaşam",
  title: "Teknede ilk hafta",
  description: "Nereden başlamalı?",
  image: "/media/guides/yacht-windlass-v1.webp",
  minutes: 4,
  date: "3 Nisan 2026",
};
const nothingNew = { posts: { en: [], tr: [] } };
const picture = {
  __esModule: true,
  default: () => null,
  getImageProps: ({ src }) => ({ props: { src, srcSet: src } }),
};

function homePage({ content = nothingNew, language = "tr", ...more } = {}) {
  const { draw, requested } = drawing({
    language,
    ...more,
    mocks: {
      "next/image": picture,
      "app/components/site/SiteFooter.tsx": { SiteFooter: () => null },
    },
  });
  const html = draw("app/components/home/HomePage.tsx", "HomePage", content);
  return {
    html,
    requested,
    text: readable(html),
    links: links(html),
    places: links(html).map(([, href]) => href),
  };
}

test("a visitor is told what BlueDeck is for, in both languages", () => {
  const turkish = homePage();
  assert.match(turkish.html, /<h1\b/);
  for (const words of [
    "Yatın. Ekibin. Senin BlueDeck’in.",
    "Yatlar için operasyon sistemi.",
    "Yatınızı açın, durumu bir bakışta görün.",
    "Kontrol listeleri",
    "Bakım",
    "Dinlenme saatleri",
    "Mürettebat ve IMO listesi",
    "Kaptanlar, yat sahipleri ve yönetimler",
    "Üç adımda başlayın",
    "Güven ve gizlilik",
  ]) {
    assert.ok(turkish.text.includes(words), words);
  }
  const english = homePage({ language: "en" });
  assert.ok(english.text.includes("Your yacht. Your crew. Your BlueDeck."));
  // Nothing of one language stands on the page of the other one.
  assert.doesNotMatch(english.text, /[ğışİ]/);
  assert.deepEqual(english.places, turkish.places);
  for (const place of turkish.places) assert.ok(pageExists(place), place);
  assert.deepEqual(turkish.places, [
    "/signup",
    "/features",
    "/features",
    "/features",
    "/signup?next=%2Fyachts",
    "/signup/crew",
    "/trust",
    "/signup",
  ]);
});

test("articles are there as soon as there are any", () => {
  assert.doesNotMatch(homePage().text, /Blogdan/);
  const full = homePage({ content: { posts: { en: [], tr: [article] } } });
  assert.match(full.text, /Blogdan Bütün yazılar Teknede ilk hafta/);
  assert.ok(full.places.includes("/blog/first-week-onboard"));
});

test("a member is led to the own pages", () => {
  const ways = (role) => homePage({ account: signedIn(role) }).places;
  assert.deepEqual(ways("captain").slice(0, 2), ["/dashboard", "/messages"]);
  // Below the first two ways: what fits the kind of the account.
  const own = (role) =>
    ways(role)
      .slice(2)
      .filter((place) => /^\/(yachts|dashboard|signup.+)/.test(place));
  assert.deepEqual(own("crew"), ["/dashboard"]);
  assert.deepEqual(own("captain"), ["/yachts", "/dashboard"]);
  // Nobody is asked to open an account they cannot have as well.
  assert.deepEqual(own("owner"), ["/yachts"]);
});

test("before anybody is known both ways in are ready", () => {
  const { draw } = drawing({
    language: "en",
    mocks: { "app/lib/signedInUser.ts": { useSignedInUser: () => null } },
  });
  const html = draw("app/components/home/HomeHero.tsx", "HomeHero");
  assert.match(html, /data-only="visitor">.*Create account/);
  assert.match(html, /data-only="member">.*Open my dashboard/);
});

/** Prepares the page with what the blog answers. */
function prepare(blogArticles) {
  const { homePageContent } = loadModule("app/lib/homePageServer.ts", {
    "app/lib/blogPagesServer.ts": { blogArticles },
  });
  return homePageContent();
}

test("the page is prepared with the three newest articles", async () => {
  const asked = [];
  const content = await prepare(async (maximum) => {
    asked.push(maximum);
    return { en: [], tr: [article] };
  });
  assert.deepEqual(content, { posts: { en: [], tr: [article] } });
  assert.deepEqual(asked, [3]);
});

test("a page that cannot be renewed stays as it is", async (t) => {
  const told = t.mock.method(console, "warn", () => {}).mock;
  const broken = async () => {
    throw new Error("unavailable");
  };
  await assert.rejects(prepare(broken), /unavailable/);
  assert.equal(told.callCount(), 0);

  // While the site is being built there is no page yet that could stay.
  process.env.NEXT_PHASE = "phase-production-build";
  t.after(() => delete process.env.NEXT_PHASE);
  assert.deepEqual(await prepare(broken), nothingNew);
  assert.equal(told.callCount(), 1);
});

test("prepared pages are renewed under the address they really have", (t) => {
  t.mock.method(console, "error", () => {});
  const renewed = [];
  const { renewBlog } = loadModule("app/lib/pageRenewal.ts", {
    "next/cache": {
      revalidatePath: (page, kind) => renewed.push([page, kind]),
    },
  });
  renewBlog();
  assert.deepEqual(
    renewed.map(([page]) => page),
    ["/[lang]", "/[lang]/blog", "/[lang]/blog/[slug]"],
  );
  for (const [page, kind] of renewed) {
    assert.equal(kind, "page");
    const file = new URL(`../app${page}/page.tsx`, import.meta.url);
    assert.ok(existsSync(file), page);
  }
  // What was changed is saved already: a problem here must not undo it.
  const broken = loadModule("app/lib/pageRenewal.ts", {
    "next/cache": {
      revalidatePath() {
        throw new Error("no cache");
      },
    },
  });
  assert.doesNotThrow(broken.renewBlog);
});
