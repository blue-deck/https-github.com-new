import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { drawing, links, readable } from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { pageExists } from "./helpers/pages.mjs";

const { articleIn, articleSummary, createEmptyBlogTranslation } =
  loadModule("app/lib/blog.ts");

const texts = {
  en: {
    ...createEmptyBlogTranslation(),
    title: "Your first yacht job",
    description: "Where to begin.",
    imageAlt: "A white motor yacht",
    takeaway: "Say clearly what you can do.",
    sections: [
      {
        id: "choose-a-role",
        title: "Choose a role",
        paragraphs: ["Every department works differently.", "Ask around."],
        bullets: ["Deck", "Interior"],
      },
    ],
    checklist: ["My CV is up to date."],
    ctaTitle: "Begin with your profile",
    ctaDescription: "Everything in one place.",
    ctaLabel: "Open my profile",
    ctaHref: "/profile",
    seoTitle: "How to find your first yacht job | BlueDeck Blog",
    seoDescription: "The first steps.",
  },
  tr: {
    ...createEmptyBlogTranslation(),
    title: "Yatta ilk işiniz </script>",
    description: "Nereden başlamalı?",
    imageAlt: "Beyaz bir motor yat",
    sections: [
      {
        id: "rol-secin",
        title: "Bir rol seçin",
        paragraphs: ["Her bölüm farklı çalışır."],
      },
    ],
    checklist: ["CV’m güncel."],
  },
};

/** An article as the database keeps it. */
const post = (slug, more = {}, content = texts) => ({
  id: slug,
  status: "published",
  draft: null,
  published: {
    slug,
    categoryId: "career",
    coverImage: "/media/guides/yacht-career-v1.webp",
    author: "BlueDeck Blog",
    content,
    ...more,
  },
  publishedAt: "2026-09-26T21:30:00Z",
  publishedUpdatedAt: "2026-10-02T09:00:00Z",
});

test("an article is there in the language asked for, or in its only one", () => {
  const { published, publishedAt } = post("first-yacht-job");
  const tr = articleIn(published, "tr", publishedAt);
  assert.equal(tr.language, "tr");
  assert.equal(tr.category, "Kariyer");
  // The day in Türkiye, wherever the page is prepared.
  assert.equal(tr.date, "27 Eylül 2026");
  assert.equal(articleIn(published, "en", publishedAt).category, "Career");
  assert.equal(tr.minutes, 1);

  const onlyTurkish = { ...published, content: { tr: texts.tr } };
  const instead = articleIn(onlyTurkish, "en", null);
  assert.equal(instead.language, "tr");
  assert.equal(instead.title, texts.tr.title);
  // What has not been published yet has no day.
  assert.equal(instead.date, "");
});

test("a list does not carry the texts of its articles", () => {
  const { published, publishedAt } = post("first-yacht-job");
  assert.deepEqual(articleSummary(articleIn(published, "en", publishedAt)), {
    slug: "first-yacht-job",
    categoryId: "career",
    category: "Career",
    title: "Your first yacht job",
    description: "Where to begin.",
    image: "/media/guides/yacht-career-v1.webp",
    minutes: 1,
    date: "27 September 2026",
  });
});

/** What the pages get of these articles. */
const blog = (...posts) =>
  loadModule("app/lib/blogPagesServer.ts", {
    "app/lib/blogServer.ts": {
      getPublishedBlogPosts: async () => posts,
      getPublishedBlogPost: async (slug) =>
        posts.find(({ id }) => id === slug) ?? null,
    },
  });
const slugs = (articles) => articles.map(({ slug }) => slug);

test("the pages get what is published, in both languages", async () => {
  const { blogArticles, blogArticle, blogAddresses } = blog(
    post("newest"),
    post("second"),
    post("third"),
    post("oldest"),
  );
  const all = await blogArticles();
  assert.deepEqual(slugs(all.en), ["newest", "second", "third", "oldest"]);
  assert.deepEqual(slugs(all.tr), slugs(all.en));
  assert.equal(all.tr[0].title, texts.tr.title);
  assert.deepEqual(slugs((await blogArticles(3)).tr), [
    "newest",
    "second",
    "third",
  ]);

  const { article, others, updatedAt } = await blogArticle("second");
  assert.equal(article.en.title, texts.en.title);
  assert.equal(article.tr.title, texts.tr.title);
  assert.deepEqual(slugs(others.en), ["newest", "third"]);
  assert.equal(updatedAt, "2026-10-02T09:00:00Z");
  assert.equal(await blogArticle("nothing-here"), null);
  assert.deepEqual((await blogAddresses())[0], {
    slug: "newest",
    changedAt: "2026-10-02T09:00:00Z",
  });

  // A working copy never gets out by mistake.
  const draft = { ...post("draft"), published: null };
  await assert.rejects(blog(draft).blogArticles(), /no published text/);
});

const picture = {
  "next/image": { __esModule: true, default: () => null },
  "app/components/site/SiteFooter.tsx": { SiteFooter: () => null },
};
/** Articles as the blog gets them. */
const listed = (...posts) => blog(...posts).blogArticles();

test("the blog lists its articles, or says that there are none", async () => {
  const page = (articles, language) =>
    drawing({ language, mocks: picture }).draw(
      "app/[lang]/blog/BlogPage.tsx",
      "BlogPage",
      { articles },
    );
  const none = readable(page({ en: [], tr: [] }, "tr"));
  assert.match(none, /Henüz yazı yok/);

  const html = page(await listed(post("a"), post("b")), "en");
  assert.deepEqual(links(html), [
    ["Your first yacht job", "/blog/a"],
    ["Your first yacht job", "/blog/b"],
  ]);
  assert.match(html, /<h1>Blog<\/h1>/);
  assert.equal(html.match(/<h2>/g).length, 2);
  // Two articles are seen at a glance.
  assert.doesNotMatch(html, /<button/);
});

test("with more articles one can choose a topic", async () => {
  const { react, show } = stage();
  const { BlogPage } = loadModule("app/[lang]/blog/BlogPage.tsx", {
    ...picture,
    react,
    "next/link": { __esModule: true, default: () => null, useLinkStatus() {} },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "tr" }),
    },
  });
  const articles = await listed(
    ...["a", "b", "c", "d", "e"].map((slug) => post(slug)),
    post("f", { categoryId: "onboard-life" }),
    post("g", { categoryId: "onboard-life" }),
  );
  const page = show(() => BlogPage({ articles }));
  const part = (name) =>
    partsOf(page.now).find(({ type }) => type.name === name)?.props;
  assert.deepEqual(
    part("Segments").options.map(({ label }) => label),
    // Topics nobody has written about yet are not offered.
    ["Hepsi", "Kariyer", "Teknede yaşam"],
  );
  assert.equal(part("BlogCards").articles.length, 7);
  part("Segments").onChange("onboard-life");
  assert.deepEqual(slugs(part("BlogCards").articles), ["f", "g"]);
  part("Segments").onChange("all");
  assert.equal(part("BlogCards").articles.length, 7);
});

/** The page of an article as it is drawn. */
async function article(slug, language, ...posts) {
  const { article: read, others } = await blog(...posts).blogArticle(slug);
  const html = drawing({ language, mocks: picture }).draw(
    "app/[lang]/blog/[slug]/ArticlePage.tsx",
    "ArticlePage",
    { article: read, others },
  );
  return { html, text: readable(html), links: links(html) };
}

test("an article is read from its title to the next one", async () => {
  const page = await article("a", "en", post("a"), post("b"));
  assert.equal(
    page.text,
    [
      "Blog",
      "Your first yacht job Where to begin.",
      "Career · 27 September 2026 · 1 min read",
      "Say clearly what you can do.",
      "Choose a role Every department works differently. Ask around.",
      "Deck Interior",
      "Checklist My CV is up to date.",
      "Begin with your profile Everything in one place. Open my profile",
      "More articles Your first yacht job Where to begin. Career · 1 min read",
    ].join(" "),
  );
  // Links to a part of an article keep working.
  assert.match(page.html, /<section id="choose-a-role">/);
  assert.deepEqual(
    page.links.map(([, href]) => href),
    ["/blog", "/profile", "/blog/b"],
  );
  for (const [, href] of page.links) assert.ok(pageExists(href), href);
});

test("an article speaks one language, also when it has no other", async () => {
  const turkish = await article("a", "tr", post("a"));
  assert.match(turkish.html, /<article lang="tr"/);
  assert.match(turkish.text, /Kariyer · 27 Eylül 2026 · 1 dk okuma/);
  assert.match(turkish.text, /Kontrol listesi CV’m güncel\.$/);

  const only = post("a", {}, { tr: texts.tr });
  const instead = await article("a", "en", only, post("b"));
  assert.match(instead.html, /<article lang="tr"/);
  assert.match(instead.text, /1 dk okuma/);
  // The page around it stays in the visitor's language.
  assert.match(instead.text, /More articles/);
});

/** The server's side of the page of an article. */
function serverPage(...posts) {
  const { default: Page, ...rest } = loadModule(
    "app/[lang]/blog/[slug]/page.tsx",
    {
      "app/lib/blogPagesServer.ts": blog(...posts),
      "app/[lang]/blog/[slug]/ArticlePage.tsx": { ArticlePage: () => null },
      "next/navigation": {
        notFound() {
          throw new Error("not found");
        },
      },
    },
  );
  const at = (lang, slug) => ({ params: Promise.resolve({ lang, slug }) });
  return {
    ...rest,
    open: (lang, slug) => Page(at(lang, slug)),
    called: (lang, slug) => rest.generateMetadata(at(lang, slug)),
  };
}

test("search engines learn about an article in the language of the page", async () => {
  const page = serverPage(post("a", { author: "Elif Kaya" }), post("b"));
  const en = await page.called("en", "a");
  assert.equal(en.title, "How to find your first yacht job | BlueDeck Blog");
  assert.equal(en.description, "The first steps.");
  assert.deepEqual(en.alternates, { canonical: "/blog/a" });
  assert.equal(en.openGraph.type, "article");
  assert.equal(en.openGraph.images[0].alt, "A white motor yacht");
  const tr = await page.called("tr", "a");
  assert.equal(tr.title, `${texts.tr.title} | BlueDeck Blog`);
  assert.equal(tr.openGraph.locale, "tr_TR");

  const script = partsOf(await page.open("tr", "a")).find(
    ({ type }) => type === "script",
  ).props.dangerouslySetInnerHTML.__html;
  // Nothing an editor writes can end the script.
  assert.doesNotMatch(script, /</);
  const said = JSON.parse(script);
  assert.equal(said.headline, texts.tr.title);
  assert.equal(said.inLanguage, "tr");
  assert.deepEqual(said.author, { "@type": "Person", name: "Elif Kaya" });
  assert.match(said.image, /^https:\/\/[^/]+\/media\/guides\/yacht-career/);
  assert.match(said.mainEntityOfPage, /\/blog\/a$/);
});

test("a picture from the storage keeps its own address", async () => {
  const coverImage =
    "https://onftggrmmpvvwgxxzywo.supabase.co/storage/v1/object/public/blog-media/a.webp";
  const page = serverPage(post("a", { coverImage }));
  const [script] = partsOf(await page.open("en", "a")).filter(
    ({ type }) => type === "script",
  );
  const { image } = JSON.parse(script.props.dangerouslySetInnerHTML.__html);
  assert.equal(image, coverImage);
});

test("the pages of the blog are prepared ahead, and an unknown one is not found", async () => {
  const page = serverPage(post("a"));
  await assert.rejects(page.open("en", "nothing-here"), /not found/);
  await assert.rejects(page.called("en", "nothing-here"), /not found/);
  assert.deepEqual(page.generateStaticParams(), []);
  const list = loadModule("app/[lang]/blog/page.tsx", {
    "app/lib/blogPagesServer.ts": blog(post("a")),
    "app/[lang]/blog/BlogPage.tsx": { BlogPage: () => null },
  });
  for (const { dynamic, revalidate } of [page, list]) {
    assert.deepEqual([dynamic, revalidate], ["force-static", 300]);
  }
  const { articles } = (await list.default()).props;
  assert.deepEqual(slugs(articles.tr), ["a"]);
  const words = await list.generateMetadata({
    params: Promise.resolve({ lang: "tr" }),
  });
  assert.deepEqual(words.openGraph.images, [
    "/media/guides/yacht-career-v1.webp",
  ]);
  assert.match(words.title, /BlueDeck Blog$/);
});

test("the covers of the first articles stay where they are", () => {
  // The articles in the database name them.
  for (const name of ["bridge", "career", "windlass"]) {
    const file = `../public/media/guides/yacht-${name}-v1.webp`;
    assert.ok(existsSync(new URL(file, import.meta.url)), name);
  }
});
