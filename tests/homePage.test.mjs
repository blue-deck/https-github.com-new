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
import { partsOf, stage } from "./helpers/hooks.mjs";
import { jobId } from "./helpers/jobs.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { pageExists } from "./helpers/pages.mjs";

const job = {
  id: jobId,
  position: "Stewardess",
  employmentType: "seasonal",
  candidateType: "individual",
  yachtType: "motor_yacht",
  yachtProgram: null,
  yachtLength: 45,
  yachtLengthUnit: "m",
  location: "Göcek, Türkiye",
  startDate: "",
  salary: null,
  publishedAt: "2026-04-03T10:00:00Z",
};
const article = {
  slug: "first-yacht-job",
  categoryId: "career",
  category: "Kariyer",
  title: "Yatta ilk işiniz",
  description: "Nereden başlamalı?",
  image: "/media/guides/yacht-career-v1.webp",
  imageAlt: "",
  minutes: 4,
  date: "3 Nisan 2026",
  publishedAt: "2026-04-03T10:00:00Z",
};
const nothingNew = { jobs: [], posts: { en: [], tr: [] } };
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
    actions: buttons(html),
  };
}

test("a visitor is told what BlueDeck is for, in both languages", () => {
  const turkish = homePage();
  assert.match(turkish.html, /<h1\b/);
  for (const words of [
    "Kariyerin. Ekibin. Senin BlueDeck’in.",
    "Denizde yeni bir başlangıç.",
    "Profesyonel ekibinizi bulun.",
    "Kendi yatınızı yönetin.",
    "Güven ve gizlilik",
  ]) {
    assert.ok(turkish.text.includes(words), words);
  }
  const english = homePage({ language: "en" });
  assert.ok(english.text.includes("Your career. Your crew. Your BlueDeck."));
  // Nothing of one language stands on the page of the other one.
  assert.doesNotMatch(english.text, /[ğışİ]/);
  assert.deepEqual(english.places, turkish.places);
  for (const place of turkish.places) assert.ok(pageExists(place), place);
  assert.deepEqual(turkish.places, [
    "/signup/crew",
    "/signup?next=%2Fhiring",
    "/yacht-os",
    "/trust",
    "/signup",
  ]);
});

test("job posts and articles are there as soon as there are any", () => {
  const empty = homePage();
  assert.doesNotMatch(empty.text, /Yeni ilanlar|Blogdan/);
  const full = homePage({
    content: { jobs: [job], posts: { en: [], tr: [article] } },
  });
  assert.match(full.text, /Yeni ilanlar Bütün ilanlar Hostes Göcek/);
  assert.match(full.text, /Blogdan Bütün yazılar Yatta ilk işiniz/);
  for (const place of ["/jobs", `/jobs/${jobId}`, "/blog"]) {
    assert.ok(full.places.includes(place), place);
  }
  assert.ok(full.places.includes("/blog/first-yacht-job"));
});

test("a member is led to the own pages", () => {
  const ways = (role, more) =>
    homePage({ account: signedIn(role, more) }).places.slice(0, 2);
  assert.deepEqual(ways("crew"), ["/profile", "/find-crew"]);
  assert.deepEqual(ways("captain"), ["/profile", "/hiring/jobs/new"]);
  assert.deepEqual(ways("owner"), ["/jobs", "/hiring/jobs/new"]);
  assert.deepEqual(ways("owner", { canPostJobs: false }), [
    "/jobs",
    "/find-crew",
  ]);
});

test("whoever has blocked somebody does not see their job posts", () => {
  const account = signedIn("crew", { blocksPeople: true });
  const content = { ...nothingNew, jobs: [job] };
  const waiting = homePage({ account, content });
  assert.deepEqual(waiting.requested, ["/api/jobs"]);
  assert.doesNotMatch(waiting.text, /Yeni ilanlar/);
  const other = { ...job, id: "20000000-0000-4000-8000-000000000007" };
  const own = homePage({
    account,
    content,
    answers: { "/api/jobs": { jobs: [other, other, other, other] } },
  });
  assert.equal(
    own.places.filter((place) => place === `/jobs/${other.id}`).length,
    3,
  );
  assert.ok(!own.places.includes(`/jobs/${jobId}`));
  // Everybody else gets the page as it was prepared, without another request.
  const usual = homePage({ account: signedIn("crew"), content });
  assert.ok(!usual.requested.includes("/api/jobs"));
  assert.ok(usual.places.includes(`/jobs/${jobId}`));
});

/** The search of the home page in use. */
function search(account = { status: "signed-out", capabilities: null }) {
  const { react, show } = stage();
  const opened = [];
  const { HomeSearch } = loadModule("app/components/home/HomeSearch.tsx", {
    react,
    "next/link": { __esModule: true, default: "a" },
    "next/navigation": {
      useRouter: () => ({ push: (address) => opened.push(address) }),
    },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "tr" }),
    },
    "app/lib/accountAccess.ts": { useAccountAccess: () => account },
    "app/lib/supabase.ts": { supabase: {} },
  });
  const drawn = show(() => HomeSearch());
  const part = (name) =>
    partsOf(drawn.now).find(({ type }) => (type.name || type) === name).props;
  return {
    opened,
    get form() {
      return part("form");
    },
    get lists() {
      return part("Segments");
    },
    get field() {
      return part("SearchInput");
    },
    send() {
      part("form").onSubmit({ preventDefault() {} });
      return opened.at(-1);
    },
  };
}

test("one field searches the job posts or the crew", () => {
  const visitor = search();
  assert.deepEqual(
    visitor.lists.options.map(({ label }) => label),
    ["İş bul", "Mürettebat bul"],
  );
  assert.equal(visitor.lists.value, "jobs");
  // Without a word the whole list opens.
  visitor.field.onChange("  ");
  assert.equal(visitor.send(), "/jobs");
  visitor.field.onChange(" Şef & aşçı ");
  assert.equal(visitor.send(), "/jobs?q=%C5%9Eef+%26+a%C5%9F%C3%A7%C4%B1");
  // The word stays when the other list is chosen.
  visitor.lists.onChange("crew");
  assert.equal(visitor.lists.value, "crew");
  assert.match(visitor.send(), /^\/find-crew\?q=%C5%9Eef/);
});

test("the search works before the page has woken up", () => {
  const visitor = search();
  // The browser itself then opens the list with the word that was typed.
  assert.deepEqual(
    [visitor.form.method, visitor.form.action, visitor.field.name],
    ["get", "/jobs", "q"],
  );
  visitor.lists.onChange("crew");
  assert.equal(visitor.form.action, "/find-crew");
});

test("owners and managers start with the crew, everybody else with jobs", () => {
  const first = (role, more) => search(signedIn(role, more)).lists.value;
  assert.equal(first("crew"), "jobs");
  assert.equal(first("captain"), "jobs");
  assert.equal(first("owner"), "crew");
  assert.equal(first("management"), "crew");
  const owner = search(signedIn("owner"));
  owner.lists.onChange("jobs");
  assert.equal(owner.send(), "/jobs");
});

/** Prepares the page with what the database answers. */
function prepare({ found, published }) {
  const asked = [];
  const { homePageContent } = loadModule("app/lib/homePageServer.ts", {
    "app/lib/publicJobSearchServer.ts": {
      searchPublicJobs: async (filters, viewer) => {
        asked.push([filters.limit, viewer]);
        return found;
      },
    },
    "app/[lang]/blog/_components/published-guides.ts": {
      getPublishedPosts: async () => published,
      publishedSummaries: (posts) => ({ en: posts, tr: posts }),
    },
  });
  return { asked, content: homePageContent() };
}

test("the page is prepared with the three newest posts and articles", async () => {
  const { asked, content } = prepare({
    found: { ok: true, jobs: [job] },
    published: [1, 2, 3, 4],
  });
  assert.deepEqual(await content, {
    jobs: [job],
    posts: { en: [1, 2, 3], tr: [1, 2, 3] },
  });
  // Nobody in particular looks at it: the same page goes to everybody.
  assert.deepEqual(asked, [[3, null]]);
});

test("a page that cannot be renewed stays as it is", async (t) => {
  const told = t.mock.method(console, "warn", () => {}).mock;
  const broken = {
    found: { ok: false, status: 503, error: "unavailable" },
    published: [],
  };
  await assert.rejects(prepare(broken).content, /unavailable/);
  assert.equal(told.callCount(), 0);

  // While the site is being built there is no page yet that could stay.
  process.env.NEXT_PHASE = "phase-production-build";
  t.after(() => delete process.env.NEXT_PHASE);
  assert.deepEqual(await prepare(broken).content, nothingNew);
  assert.equal(told.callCount(), 1);
});

test("prepared pages are renewed under the address they really have", (t) => {
  t.mock.method(console, "error", () => {});
  const renewed = [];
  const { renewHomePage, renewBlog } = loadModule("app/lib/pageRenewal.ts", {
    "next/cache": {
      revalidatePath: (page, kind) => renewed.push([page, kind]),
    },
  });
  renewHomePage();
  assert.deepEqual(renewed.splice(0), [["/[lang]", "page"]]);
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
  assert.doesNotThrow(broken.renewHomePage);
});
