import assert from "node:assert/strict";
import test from "node:test";
import { articleDocument } from "./helpers/blog.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const {
  blogLimits,
  blogSlug,
  isBlogSlug,
  missingParts,
  readBlogDocument,
  uploadedCoverFile,
  uploadedCoverLink,
} = loadModule("app/lib/blogDocument.ts");
const { articleForm, articleFrom, newTextForm } = loadModule(
  "app/lib/blogForm.ts",
);
const { emptyBlogText } = loadModule("app/lib/blog.ts");

const cover = uploadedCoverLink("0f8fad5b-d9cb-469f-a165-70867728950e.webp");

/** The sample article with a change to its English words. */
function withText(change) {
  const document = articleDocument();
  Object.assign(document.content.en, change);
  return document;
}

test("a title becomes an address, also a Turkish one", () => {
  for (const [title, address] of [
    ["İlk gece vardiyanız", "ilk-gece-vardiyaniz"],
    ["  IŞIK, İĞNE & ÇÖP!  ", "isik-igne-cop"],
    ["Göcek’te 3 gün", "gocek-te-3-gun"],
    ["…", ""],
  ]) {
    assert.equal(blogSlug(title), address, title);
  }
  const long = blogSlug("yat ".repeat(60));
  assert.ok(long.length <= blogLimits.slug);
  assert.ok(isBlogSlug(long), long);
  for (const wrong of ["", "İlk", "a--b", "-a", "a/b", "a".repeat(101)]) {
    assert.equal(isBlogSlug(wrong), false, wrong);
  }
});

test("an article is read in its proper form, and nothing else comes along", () => {
  const document = articleDocument();
  assert.deepEqual(readBlogDocument(document), document);
  // The order of the parts is always the same: equal articles look equal.
  const { content, slug, ...rest } = document;
  const { title, ...words } = content.en;
  const mixed = {
    ...rest,
    slug,
    script: "<script>",
    content: { fr: {}, tr: content.tr, en: { ...words, title } },
  };
  assert.equal(
    JSON.stringify(readBlogDocument(mixed)),
    JSON.stringify(document),
  );
  const spaced = readBlogDocument(
    withText({ title: "  Your first night watch ", checklist: ["", " A "] }),
  );
  assert.equal(spaced.content.en.title, "Your first night watch");
  assert.deepEqual(spaced.content.en.checklist, ["A"]);
  // Articles from before the points of a section were added.
  const [{ bullets, ...section }] = content.en.sections;
  assert.equal(bullets.length, 2);
  assert.deepEqual(
    readBlogDocument(withText({ sections: [section] })).content.en.sections[0]
      .bullets,
    [],
  );
});

test("whatever is not an article is refused", () => {
  const section = articleDocument().content.en.sections[0];
  for (const [what, document] of Object.entries({
    nothing: null,
    "a list": [articleDocument()],
    "no language": articleDocument({ content: {} }),
    "another language": articleDocument({ content: { fr: {} } }),
    "a wrong address": articleDocument({ slug: "../admin" }),
    "another topic": articleDocument({ categoryId: "news" }),
    "no title": withText({ title: undefined }),
    "a long title": withText({ title: "a".repeat(blogLimits.title + 1) }),
    "hidden signs": withText({ title: "A\u0000B" }),
    "no sections": withText({ sections: null }),
    "a section twice": withText({ sections: [section, section] }),
    "a wrong section": withText({ sections: [{ ...section, id: "A b" }] }),
    "too many sections": withText({
      sections: Array.from({ length: blogLimits.sections + 1 }, (_, n) => ({
        ...section,
        id: `part-${n}`,
      })),
    }),
    "a long section": withText({
      sections: [{ ...section, paragraphs: Array(3).fill("a".repeat(9_000)) }],
    }),
    "a wrong list": withText({ checklist: ["A", 4] }),
  })) {
    assert.equal(readBlogDocument(document), null, what);
  }
});

test("pictures and buttons stay with BlueDeck", () => {
  for (const coverImage of ["", "/media/guides/yacht-bridge-v1.webp", cover]) {
    const document = articleDocument({ coverImage });
    assert.equal(readBlogDocument(document)?.coverImage, coverImage);
  }
  for (const coverImage of [
    "https://attacker.example/image.webp",
    "//attacker.example/image.webp",
    `${cover}?token=1`,
    cover.replace("blog-media", "crew-portfolio"),
    `${cover.slice(0, cover.lastIndexOf("/"))}/../documents/a.webp`,
    "/media/guides/../../secret.webp",
  ]) {
    assert.equal(readBlogDocument(articleDocument({ coverImage })), null);
  }
  for (const ctaHref of ["/support", "/features?from=blog", ""]) {
    assert.ok(readBlogDocument(withText({ ctaHref })), ctaHref);
  }
  for (const ctaHref of [
    "javascript:alert(1)",
    "https://attacker.example",
    "//attacker.example",
    "/%2fattacker.example",
    "/%5Cattacker.example",
    "/\\attacker.example",
    "jobs",
  ]) {
    assert.equal(readBlogDocument(withText({ ctaHref })), null, ctaHref);
  }

  assert.equal(
    uploadedCoverFile(cover),
    "0f8fad5b-d9cb-469f-a165-70867728950e.webp",
  );
  assert.equal(uploadedCoverFile("/media/guides/yacht-bridge-v1.webp"), "");
});

test("an article says what it still needs", () => {
  assert.deepEqual(missingParts(articleDocument()), []);
  assert.deepEqual(
    missingParts(
      articleDocument({
        coverImage: "",
        content: { tr: { ...emptyBlogText(), title: "Başlık" } },
      }),
    ),
    [
      { part: "cover" },
      { part: "description", language: "tr" },
      { part: "sections", language: "tr" },
    ],
  );
  const { sections } = articleDocument().content.en;
  assert.deepEqual(
    missingParts(
      withText({
        title: "",
        ctaLabel: "",
        sections: [
          ...sections,
          { ...sections[0], paragraphs: [], bullets: [] },
          // Points alone are enough.
          { ...sections[0], paragraphs: [] },
          { ...sections[0], title: "" },
        ],
      }),
    ),
    [
      { part: "title", language: "en" },
      { part: "section", language: "en", number: 2 },
      { part: "section", language: "en", number: 4 },
      { part: "button", language: "en" },
    ],
  );
});

test("the form gives back the article it was opened with", () => {
  const document = articleDocument({ coverImage: cover });
  const form = articleForm(document);
  assert.equal(
    form.content.en.sections[0].text,
    "Every department works differently.\n\nAsk around.",
  );
  assert.equal(form.content.en.sections[0].points, "Deck\nInterior");
  assert.deepEqual(articleFrom(form, document), document);
  // An article in one language does not get a second one by itself.
  const turkish = articleDocument({ content: { tr: document.content.tr } });
  assert.deepEqual(articleFrom(articleForm(turkish), turkish), turkish);
});

test("what people write and paste becomes tidy", () => {
  const document = articleDocument();
  const form = articleForm(document);
  Object.assign(form.content.en, {
    title: "  Two\n lines ",
    checklist: "• Passport\n\n☐ Medical\n3. Shoes",
  });
  form.content.en.sections[0].text = "One.\r\n\r\n\r\n  Two.\nThree.";
  form.content.en.sections[0].points = "- Deck\n* Interior\n";
  form.content.en.sections.push(newTextForm().sections[0]);
  const { en } = articleFrom(form, document).content;
  assert.equal(en.title, "Two lines");
  assert.deepEqual(en.checklist, ["Passport", "Medical", "Shoes"]);
  // An empty section at the end is only an open place.
  assert.equal(en.sections.length, 1);
  assert.deepEqual(en.sections[0].paragraphs, ["One.", "Two.", "Three."]);
  assert.deepEqual(en.sections[0].bullets, ["Deck", "Interior"]);
});

test("without a page to go to there is no button", () => {
  const document = articleDocument();
  const form = articleForm(document);
  form.content.en.ctaHref = "";
  const { en } = articleFrom(form, document).content;
  assert.deepEqual(
    [en.ctaTitle, en.ctaDescription, en.ctaLabel, en.ctaHref],
    ["", "", "", ""],
  );
  assert.equal(en.takeaway, document.content.en.takeaway);
});

test("the address follows what is written, and never gets lost", () => {
  const document = articleDocument();
  const slugOf = (slug) =>
    articleFrom({ ...articleForm(document), slug }, document).slug;
  assert.equal(slugOf("İlk İşiniz!"), "ilk-isiniz");
  assert.equal(slugOf("  "), document.slug);
});

test("there is always a section to begin with", () => {
  const [section, ...more] = newTextForm().sections;
  assert.deepEqual(more, []);
  assert.deepEqual([section.title, section.text, section.points], ["", "", ""]);
  assert.ok(isBlogSlug(section.id));
});
