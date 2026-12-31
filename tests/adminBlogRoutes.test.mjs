import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { articleDocument, articleTexts } from "./helpers/blog.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { picture } from "./helpers/photos.mjs";

const admin = "11111111-1111-4111-8111-111111111111";
const id = "33333333-3333-4333-8333-333333333333";
const { uploadedCoverFile, uploadedCoverLink } = loadModule(
  "app/lib/blogDocument.ts",
);
const cover = (letter) =>
  uploadedCoverLink(`${letter.repeat(8)}-0000-4000-8000-000000000000.webp`);

/** An article in the database: online, and nobody has changed it since. */
const online = (document = articleDocument(), more = {}) => ({
  id,
  slug: document.slug,
  status: "published",
  draft: structuredClone(document),
  published: structuredClone(document),
  published_at: "2026-09-26T21:30:00.000Z",
  published_updated_at: "2026-10-02T09:00:00.000Z",
  updated_at: "2026-10-02T09:00:00.000Z",
  version: 4,
  ...more,
});
const draft = (document, more = {}) =>
  online(document, {
    status: "draft",
    published: null,
    published_at: null,
    published_updated_at: null,
    ...more,
  });

/** The addresses for the blog, on a database with these articles. */
function office(articles, options = {}) {
  const database = fakeDatabase(
    { blog_posts: articles },
    {
      unique: { blog_posts: "slug" },
      defaults: {
        blog_posts: () => ({
          id: crypto.randomUUID(),
          ...draft(articleDocument(), { version: 1 }),
          id: crypto.randomUUID(),
        }),
      },
      // The database counts every change by itself.
      onUpdate: { blog_posts: (row) => (row.version += 1) },
      ...options,
    },
  );
  const renewed = [];
  const mocks = {
    ...signedInMocks(database, { app_metadata: { bluedeck_admin: true } }),
    "next/cache": { revalidatePath: (path) => renewed.push(path) },
  };
  const all = loadModule("app/api/admin/blog/route.ts", mocks);
  const one = loadModule("app/api/admin/blog/[articleId]/route.ts", mocks);
  const send = async (route, method, body, query, articleId) => {
    const response = await route[method](
      memberRequest(method, { userId: admin, body, query }),
      { params: Promise.resolve({ articleId }) },
    );
    return { status: response.status, ...(await response.json()) };
  };
  return {
    database,
    renewed,
    list: () => send(all, "GET"),
    begin: (body) => send(all, "POST", body),
    open: (articleId = id) => send(one, "GET", undefined, "", articleId),
    save(version, document, photo) {
      const form = new FormData();
      form.set("version", String(version));
      form.set(
        "document",
        typeof document === "string" ? document : JSON.stringify(document),
      );
      if (photo) form.set("cover", photo);
      return send(one, "PUT", form, "", id);
    },
    change: (version, action) =>
      send(one, "PATCH", { version, action }, "", id),
    remove: (version) =>
      send(one, "DELETE", undefined, `?version=${version}`, id),
  };
}

const outcome = ({ status, code }) => [status, code];

test("the list says how far every article is", async (t) => {
  t.mock.method(console, "error", () => {});
  const newer = articleDocument();
  newer.content.tr.title = "Yeni başlık";
  const { list } = office([
    online(),
    online(articleDocument(), { id: "b", draft: newer }),
    draft(articleDocument({ content: { tr: articleTexts.tr } }), { id: "c" }),
    // One that nobody can read does not take the others with it.
    online(articleDocument(), {
      id: "d",
      draft: { slug: "first-night-watch" },
    }),
  ]);
  const { articles } = await list();
  assert.deepEqual(
    articles.map((article) => [article.id, article.state]),
    [
      [id, "published"],
      ["b", "changed"],
      ["c", "draft"],
    ],
  );
  assert.deepEqual(articles[1].titles, {
    en: "Your first night watch",
    tr: "Yeni başlık",
  });
  assert.deepEqual(articles[2].titles, { tr: articleTexts.tr.title });
  assert.equal(articles[0].document, undefined);
});

test("a new article begins with its title and an address of its own", async () => {
  const { database, begin } = office([online()]);
  const { status, id: created } = await begin({
    title: " Göcek’te ilk gün ",
    language: "tr",
  });
  assert.equal(status, 201);
  const [{ rows }] = database.writes;
  assert.equal(rows[0].id, created);
  assert.equal(rows[0].slug, "gocek-te-ilk-gun");
  assert.equal(rows[0].status, "draft");
  assert.equal(rows[0].published, null);
  assert.deepEqual([rows[0].created_by, rows[0].updated_by], [admin, admin]);
  assert.deepEqual(Object.keys(rows[0].draft.content), ["tr"]);
  assert.equal(rows[0].draft.content.tr.title, "Göcek’te ilk gün");

  // The same title a second and a third time.
  const again = { title: "Your first night watch", language: "en" };
  const second = articleDocument({ slug: "first-night-watch" }).slug;
  assert.equal(second, "first-night-watch");
  for (const slug of ["your-first-night-watch", "your-first-night-watch-2"]) {
    assert.equal((await begin(again)).status, 201);
    assert.equal(database.writes.at(-1).rows[0].slug, slug);
  }
  // A title without a single letter.
  await begin({ title: "???", language: "en" });
  assert.equal(database.writes.at(-1).rows[0].slug, "article");

  const count = database.writes.length;
  for (const wrong of [
    { title: "  ", language: "en" },
    { title: "Titel", language: "de" },
    { title: 5, language: "en" },
    { title: "a".repeat(200), language: "en" },
  ]) {
    assert.deepEqual(outcome(await begin(wrong)), [400, "invalid_request"]);
  }
  assert.equal(database.writes.length, count);
});

test("saving never changes what readers see, publishing does", async () => {
  const article = online();
  const { save, change, renewed } = office([article]);
  const updated = articleDocument();
  updated.content.tr.title = "Yeni başlık";
  const saved = await save(4, updated);
  assert.equal(saved.status, 200);
  assert.deepEqual(
    [saved.article.state, saved.article.version],
    ["changed", 5],
  );
  assert.equal(article.draft.content.tr.title, "Yeni başlık");
  assert.equal(article.published.content.tr.title, articleTexts.tr.title);
  assert.equal(article.published_updated_at, "2026-10-02T09:00:00.000Z");
  assert.deepEqual(renewed, []);

  const published = await change(5, "publish");
  assert.deepEqual(
    [published.article.state, published.article.version],
    ["published", 6],
  );
  assert.equal(article.published.content.tr.title, "Yeni başlık");
  // The day it first came online stays.
  assert.equal(article.published_at, "2026-09-26T21:30:00.000Z");
  assert.ok(article.published_updated_at > "2026-10-02T09:00:00.000Z");
  assert.deepEqual(renewed, ["/[lang]", "/[lang]/blog", "/[lang]/blog/[slug]"]);
});

test("what is not complete can be saved, but not published", async () => {
  const article = online();
  const { save, change, renewed } = office([article]);
  const short = articleDocument();
  short.content.tr.sections = [];
  assert.equal((await save(4, short)).status, 200);
  assert.deepEqual(outcome(await change(5, "publish")), [400, "incomplete"]);
  assert.equal(article.published.content.tr.sections.length, 1);
  assert.deepEqual(renewed, []);
});

test("nobody overwrites what somebody else has just changed", async () => {
  const article = online();
  const { save, change, remove, database } = office([article]);
  for (const answer of [
    await save(3, articleDocument()),
    await change(3, "publish"),
    // A number that only looks right.
    await change("4", "publish"),
    await remove(3),
  ]) {
    assert.deepEqual(outcome(answer), [409, "changed"]);
  }
  assert.deepEqual(database.writes, []);

  // Even when the change comes in between.
  const row = online();
  const racing = office([row]);
  const { from } = racing.database;
  racing.database.from = (table) => {
    const query = from(table);
    const { update } = query;
    query.update = (values) => ((row.version += 1), update(values));
    return query;
  };
  assert.deepEqual(outcome(await racing.save(4, articleDocument())), [
    409,
    "changed",
  ]);
  assert.deepEqual(racing.database.writes[0].rows, []);
});

test("an article is taken offline before it is deleted", async () => {
  const article = online(articleDocument({ coverImage: cover("a") }));
  const { change, remove, open, renewed, database } = office([article]);
  assert.deepEqual(outcome(await remove(4)), [409, "changed"]);
  assert.deepEqual(database.removedFiles, []);

  const offline = await change(4, "unpublish");
  assert.equal(offline.article.state, "draft");
  assert.equal(renewed.length, 3);
  // Its address has been out in the world, so it is kept.
  assert.equal(offline.article.publishedAt, "2026-09-26T21:30:00.000Z");
  assert.equal((await remove(5)).ok, true);
  assert.deepEqual(database.removedFiles, [
    `blog-media/${uploadedCoverFile(cover("a"))}`,
  ]);
  assert.deepEqual(outcome(await open()), [404, "not_found"]);
  assert.deepEqual(outcome(await open("../blog")), [404, "not_found"]);
});

test("the address can be changed until the article has been online", async () => {
  const { save } = office([
    draft(articleDocument()),
    online(articleDocument({ slug: "taken" }), { id: "other" }),
  ]);
  const moved = await save(4, articleDocument({ slug: "a-better-one" }));
  assert.equal(moved.article.document.slug, "a-better-one");
  assert.deepEqual(outcome(await save(5, articleDocument({ slug: "taken" }))), [
    409,
    "slug_taken",
  ]);

  const { save: keep, database } = office([online()]);
  assert.deepEqual(outcome(await keep(4, articleDocument({ slug: "new" }))), [
    400,
    "invalid_request",
  ]);
  assert.deepEqual(database.writes, []);
});

test("only a proper article is taken", async () => {
  const { save, change, database } = office([online()]);
  for (const document of [
    "{",
    "[]",
    articleDocument({ coverImage: "https://attacker.example/a.webp" }),
    // The cover of another article: it would go when that one goes.
    articleDocument({ coverImage: cover("b") }),
  ]) {
    assert.deepEqual(outcome(await save(4, document)), [
      400,
      "invalid_request",
    ]);
  }
  const { en } = articleDocument().content;
  const endless = articleDocument({
    content: {
      en: {
        ...en,
        sections: Array.from({ length: 13 }, (_, number) => ({
          id: `part-${number}`,
          title: "",
          paragraphs: ["a".repeat(20_000)],
          bullets: [],
        })),
      },
    },
  });
  assert.deepEqual(outcome(await save(4, endless)), [413, "too_large"]);
  assert.deepEqual(outcome(await change(4, "archive")), [
    400,
    "invalid_request",
  ]);
  assert.deepEqual(database.writes, []);
});

/** A photo from a camera that notes who and where. */
async function photo(width, height, name = "photo.jpg") {
  const bytes = await picture(width, height)
    .withExif({ IFD0: { Artist: "Private camera owner" } })
    .jpeg()
    .toBuffer();
  return new File([bytes], name, { type: "image/jpeg" });
}

test("a new cover is made anew, and the old one goes when nobody sees it", async () => {
  const article = draft(articleDocument({ coverImage: cover("a") }));
  const { save, change, database } = office([article]);
  const saved = await save(4, articleDocument(), await photo(2400, 1200));
  const [{ file, bytes, options }] = database.uploads;
  assert.match(file, /^blog-media\/[0-9a-f-]{36}\.webp$/);
  assert.equal(
    saved.article.document.coverImage,
    uploadedCoverLink(file.slice("blog-media/".length)),
  );
  assert.deepEqual(options, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });
  const { format, width, exif } = await sharp(bytes).metadata();
  assert.deepEqual([format, width, exif], ["webp", 1920, undefined]);
  assert.deepEqual(database.removedFiles, [
    `blog-media/${uploadedCoverFile(cover("a"))}`,
  ]);

  // Readers still see the published one, so that one stays for now.
  await change(5, "publish");
  database.removedFiles.length = 0;
  await save(6, article.draft, await photo(1600, 900));
  assert.deepEqual(database.removedFiles, []);
  await change(7, "publish");
  assert.deepEqual(database.removedFiles, [file]);
});

test("what cannot be a cover is not kept", async (t) => {
  t.mock.method(console, "error", () => {});
  const { save, database } = office([online()]);
  for (const [cover, status, code] of [
    [await photo(799, 900), 400, "cover_too_small"],
    [await photo(1200, 449), 400, "cover_too_small"],
    [
      new File(["<svg/>"], "a.svg", { type: "image/svg+xml" }),
      415,
      "invalid_photo_type",
    ],
    [
      new File(["<script>"], "a.png", { type: "image/png" }),
      415,
      "invalid_photo_data",
    ],
    [
      new File([Buffer.alloc(4 * 1024 * 1024 + 1)], "a.png", {
        type: "image/png",
      }),
      413,
      "photo_too_large",
    ],
  ]) {
    assert.deepEqual(outcome(await save(4, articleDocument(), cover)), [
      status,
      code,
    ]);
  }
  assert.deepEqual([database.uploads, database.writes], [[], []]);

  const good = await photo(1200, 800);
  const full = office([online()], { fail: { "blog-media": "Private words" } });
  const refused = await full.save(4, articleDocument(), good);
  assert.equal(refused.status, 500);
  assert.doesNotMatch(refused.error, /Private/);
  assert.deepEqual(full.database.writes, []);

  // The cover went up, but the article could not be saved.
  const taken = office([
    draft(articleDocument()),
    online(articleDocument({ slug: "taken" }), { id: "other" }),
  ]);
  const late = await taken.save(4, articleDocument({ slug: "taken" }), good);
  assert.equal(late.code, "slug_taken");
  assert.deepEqual(
    taken.database.removedFiles,
    taken.database.uploads.map(({ file }) => file),
  );
  assert.equal(taken.database.uploads.length, 1);
});

test("a picture that already is small stays as it is", async () => {
  const { save, database } = office([online()]);
  const bytes = await picture(900, 600).webp().toBuffer();
  const file = new File([bytes], "a.webp", { type: "image/webp" });
  const saved = await save(4, articleDocument(), file);
  assert.equal(saved.status, 200, saved.error);
  const { width, height } = await sharp(database.uploads[0].bytes).metadata();
  assert.deepEqual([width, height], [900, 600]);
});

test("readers only ever get what is published", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const newer = articleDocument();
  newer.content.tr.title = "Private draft";
  const database = fakeDatabase({
    blog_posts: [
      online(articleDocument(), { draft: newer }),
      draft(articleDocument({ slug: "not-yet" }), { id: "b" }),
      online(articleDocument({ slug: "broken" }), { id: "c", published: {} }),
    ],
  });
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  const { getPublishedBlogPosts, getPublishedBlogPost } = loadModule(
    "app/lib/blogServer.ts",
    {
      react: { cache: (work) => work },
      "@supabase/supabase-js": { createClient: () => database },
    },
  );
  const all = await getPublishedBlogPosts();
  assert.deepEqual(all, [
    {
      id,
      document: articleDocument(),
      publishedAt: "2026-09-26T21:30:00.000Z",
      updatedAt: "2026-10-02T09:00:00.000Z",
    },
  ]);
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(await getPublishedBlogPost("first-night-watch"), all[0]);
  for (const slug of ["not-yet", "nothing-here", "../admin"]) {
    assert.equal(await getPublishedBlogPost(slug), null, slug);
  }
});
