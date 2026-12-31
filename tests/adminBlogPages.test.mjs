import assert from "node:assert/strict";
import test from "node:test";
import { articleDocument, articleTexts } from "./helpers/blog.mjs";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const id = "33333333-3333-4333-8333-333333333333";
const list = "/api/admin/blog";
const address = `${list}/${id}`;
const folder = "app/[lang]/admin/blog";
const { MemberApiError } = drawing();

const article = (change = {}) => ({
  id,
  state: "published",
  document: articleDocument(),
  publishedAt: "2026-09-26T21:30:00Z",
  updatedAt: "2026-10-02T09:00:00Z",
  version: 4,
  ...change,
});
const onlyIn = (language, words = {}) =>
  articleDocument({
    content: { [language]: { ...articleTexts[language], ...words } },
  });

/** A page of the administration as it is drawn. */
function page(file, name, props, answers, language = "tr") {
  const html = drawing({
    language,
    account: signedIn("owner", {}, { isAdmin: true }),
    answers,
    mocks: { "next/image": { __esModule: true, default: () => null } },
  }).draw(`${folder}/${file}`, name, props);
  return {
    html,
    text: readable(html),
    links: links(html),
    actions: buttons(html),
  };
}

test("the list shows every article and how far it is", () => {
  const all = (answer) =>
    page("AdminBlogPage.tsx", "AdminBlogPage", {}, { [list]: answer });
  const row = (change) => ({
    id,
    state: "draft",
    titles: { en: "Your first night watch", tr: "İlk gece vardiyanız" },
    categoryId: "yacht-management",
    updatedAt: "2026-10-02T09:00:00Z",
    ...change,
  });
  const some = all({
    articles: [
      row(),
      row({ id: "b", state: "published", titles: { en: "Only English" } }),
      row({ id: "c", state: "changed", categoryId: "onboard-life" }),
    ],
  });
  assert.deepEqual(some.links.slice(1), [
    [
      "İlk gece vardiyanız Yat yönetimi · 2 Eki 2026 Taslak",
      `/admin/blog/${id}`,
    ],
    ["Only English Yat yönetimi · 2 Eki 2026 Yayında", "/admin/blog/b"],
    [
      "İlk gece vardiyanız Teknede yaşam · 2 Eki 2026 Değişiklik bekliyor",
      "/admin/blog/c",
    ],
  ]);
  assert.deepEqual(some.actions, ["Yeni yazı"]);

  const none = all({ articles: [] });
  assert.match(none.text, /Henüz yazı yok/);
  assert.deepEqual(none.actions, ["Yeni yazı"]);
  const denied = all(new MemberApiError("No", 403, "administrator_only"));
  assert.match(denied.text, /Bu sayfa BlueDeck yöneticileri içindir$/);
  assert.deepEqual(denied.actions, []);
});

test("an article stands there as its readers see it, with its next step", () => {
  const open = (answer, language) =>
    page(
      "[articleId]/AdminArticlePage.tsx",
      "AdminArticlePage",
      { articleId: id },
      { [address]: answer instanceof Error ? answer : { article: answer } },
      language,
    );
  const online = open(article());
  assert.match(online.text, /Okuyucular yazıyı aşağıdaki gibi görüyor/);
  assert.match(online.text, /Adres bluedeck\.app\/blog\/first-night-watch/);
  assert.match(online.html, /<h1[^>]*>İlk gece vardiyanız/);
  assert.deepEqual(online.actions, ["Yayından kaldır", "English", "Türkçe"]);
  assert.deepEqual(online.links.slice(1, 3), [
    ["Düzenle", `/admin/blog/${id}/edit`],
    ["Sitede gör", "/blog/first-night-watch"],
  ]);

  const changed = open(article({ state: "changed" }));
  assert.deepEqual(changed.actions.slice(0, 2), [
    "Değişiklikleri yayınla",
    "Yayından kaldır",
  ]);
  const draft = open(article({ state: "draft", publishedAt: null }));
  assert.deepEqual(draft.actions.slice(0, 2), ["Yayınla", "Sil"]);
  assert.ok(!draft.links.some(([text]) => text === "Sitede gör"));
  assert.doesNotMatch(draft.text, /İlk yayın/);

  // In one language there is nothing to choose or to tell apart.
  const document = onlyIn("en", { description: "", sections: [] });
  const short = open(article({ state: "draft", document }));
  assert.match(
    short.text,
    /Yayınlamak için eksik olanlar: kısa açıklama, en az bir bölüm\./,
  );
  assert.deepEqual(short.actions, ["Sil"]);
  assert.ok(short.links.some(([text]) => text === "Tamamla"));
  const both = articleDocument();
  both.content.tr.sections[0].title = "";
  assert.match(
    open(article({ document: both }), "en").text,
    /add: heading and text of section 1 \(Turkish\)\./,
  );

  const gone = open(new MemberApiError("No", 404, "not_found"));
  assert.match(gone.text, /Böyle bir yazı yok/);
  const denied = open(new MemberApiError("No", 403, "administrator_only"));
  assert.match(denied.text, /Bu sayfa BlueDeck yöneticileri içindir$/);
});

/**
 * A part of the administration in use. `answer` is what BlueDeck answers to a
 * change, `agrees` what the administrator says when asked again.
 */
function start(file, name, props, { answer, agrees = true, language } = {}) {
  const { react, show } = stage();
  const did = [];
  const note = (what) => (text) => did.push(`${what}: ${text}`);
  const guard = {};
  const part = loadModule(`${folder}/${file}`, {
    react,
    "next/link": { __esModule: true, default: "a", useLinkStatus() {} },
    "next/navigation": {
      useRouter: () => ({
        push: note("go to"),
        replace: note("go back to"),
        refresh: () => did.push("empty the kept pages"),
      }),
      usePathname: () => "/",
    },
    "app/lib/supabase.ts": { supabase: {} },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: language || "tr" }),
    },
    "app/lib/feedback.ts": {
      notify: { success: note("said"), error: note("complained") },
      confirmAction: async ({ title }) => (did.push(`asked: ${title}`), agrees),
    },
    "app/lib/useUnsavedChangesGuard.ts": {
      useUnsavedChangesGuard: (dirty) => (guard.dirty = dirty),
    },
    "app/lib/memberApi.ts": {
      memberApi: async (to, { method, body }) => {
        did.push(`${method} ${to}`);
        guard.sent = body;
        const given =
          typeof answer === "function" ? await answer(body) : answer;
        if (given instanceof Error) throw given;
        return given;
      },
      memberApiMessage: (error) => error.message,
      changeMemberData: (to, update) => did.push(`keep ${to}`, update()),
      refreshMemberData: note("read again"),
    },
  })[name];
  const shown = show(() => part(props));
  const find = (type, matches = () => true) =>
    partsOf(shown.now).find(
      (element) =>
        (element.type.name === type || element.type === type) &&
        matches(element.props),
    )?.props;
  return {
    did,
    guard,
    find,
    show,
    /** Draws it with other properties. */
    with(change) {
      Object.assign(props, change);
      shown.again();
    },
    button: (text) =>
      partsOf(shown.now).find(
        ({ type, props }) =>
          /Button$/.test(type.name) && props.children === text,
      )?.props,
    parts: () => partsOf(shown.now),
    now: () => shown.now,
  };
}
const settled = () => new Promise(setImmediate);

test("a new article needs a title and nothing else", async () => {
  let answer = new Error("Not now.");
  const dialog = start(
    "NewArticleDialog.tsx",
    "NewArticleDialog",
    { onClose() {} },
    { answer: () => answer },
  );
  const { did, guard, find, now } = dialog;
  const begin = () => now().props.onSubmit();
  begin();
  assert.equal(find("Field").error, "Bir başlık yazın.");
  assert.deepEqual(did, []);

  find("input").onChange({ target: { value: "Göcek’te ilk gün" } });
  find("Segments").onChange("en");
  begin();
  assert.equal(now().props.busy, true);
  await settled();
  assert.equal(find("Field").error, "Not now.");
  assert.equal(now().props.busy, false);

  answer = { id };
  begin();
  await settled();
  assert.deepEqual(guard.sent, { title: "Göcek’te ilk gün", language: "en" });
  assert.deepEqual(did.slice(1), [
    `POST ${list}`,
    `read again: ${list}`,
    `go to: /admin/blog/${id}/edit`,
  ]);
});

const status = (change, options) =>
  start(
    "[articleId]/ArticleStatus.tsx",
    "ArticleStatus",
    { article: article(change) },
    options,
  );

test("publishing needs one tap, taking back a second thought", async () => {
  const answer = { article: article({ version: 5 }) };
  const { did, guard, button } = status({ state: "changed" }, { answer });
  button("Değişiklikleri yayınla").onClick();
  assert.equal(button("Değişiklikleri yayınla").pending, true);
  await settled();
  assert.deepEqual(guard.sent, { action: "publish", version: 4 });
  assert.deepEqual(did, [
    `PATCH ${address}`,
    `keep ${address}`,
    answer,
    `read again: ${list}`,
    "empty the kept pages",
    "said: Değişiklikler yayında.",
  ]);
  assert.equal(button("Değişiklikleri yayınla").pending, false);

  const careful = status({}, { agrees: false });
  careful.button("Yayından kaldır").onClick();
  await settled();
  assert.deepEqual(careful.did, ["asked: Yazı yayından kaldırılsın mı?"]);
  const sure = status({}, { answer });
  sure.button("Yayından kaldır").onClick();
  await settled();
  assert.deepEqual(sure.guard.sent, { action: "unpublish", version: 4 });
  assert.equal(sure.did.at(-1), "said: Yazı yayından kalktı.");
});

test("a deleted article is left behind", async () => {
  const { did, button } = status({ state: "draft" }, { answer: { ok: true } });
  button("Sil").onClick();
  await settled();
  assert.deepEqual(did, [
    "asked: Bu yazı silinsin mi?",
    `DELETE ${address}?version=4`,
    "said: Yazı silindi.",
    "go back to: /admin/blog",
    `read again: ${list}`,
  ]);

  // Somebody has published it meanwhile: the page shows that at once.
  const late = status({ state: "draft" }, { answer: new Error("Changed.") });
  late.button("Sil").onClick();
  await settled();
  assert.deepEqual(late.did.slice(2), [
    "complained: Changed.",
    `read again: ${list}`,
  ]);
});

/** The form of an article, with what the server makes of it. */
function editor(change = {}, options = {}) {
  const opened = article(change);
  const form = start(
    "[articleId]/edit/ArticleEditor.tsx",
    "ArticleEditor",
    { article: opened },
    {
      answer: (body) => ({
        article: {
          ...opened,
          version: Number(body.get("version")) + 1,
          document: JSON.parse(body.get("document")),
        },
      }),
      ...options,
    },
  );
  const fields = () => form.find("ArticleTextFields");
  return {
    ...form,
    fields,
    write: (words) => fields().onChange(words),
    submit: () => form.now().props.onSubmit({ preventDefault() {} }),
    saved: () => JSON.parse(form.guard.sent.get("document")),
  };
}

test("the form saves what was changed, and only then", async () => {
  const form = editor();
  assert.equal(form.guard.dirty, false);
  assert.equal(form.button("Kaydet").disabled, true);
  form.submit();
  form.button("Kaydet ve önizle").onClick();
  // There is nothing to save, so the preview opens at once.
  assert.deepEqual(form.did, [`go to: /admin/blog/${id}`]);

  form.did.length = 0;
  form.write({ title: "Yeni başlık" });
  assert.equal(form.guard.dirty, true);
  form.submit();
  assert.equal(form.button("Kaydet").pending, true);
  // Whoever goes on writing meanwhile keeps what they write.
  form.write({ description: "Daha sonra yazıldı." });
  await settled();
  assert.equal(form.guard.sent.get("version"), "4");
  assert.equal(form.guard.sent.has("cover"), false);
  assert.equal(form.saved().content.tr.title, "Yeni başlık");
  assert.equal(form.saved().content.tr.description, "Nereden başlamalı?");
  assert.deepEqual(form.saved().content.en, articleTexts.en);
  assert.deepEqual(
    form.did.filter((line) => typeof line === "string"),
    [
      `PUT ${address}`,
      `keep ${address}`,
      `read again: ${list}`,
      "said: Yazı kaydedildi.",
    ],
  );
  assert.equal(form.fields().text.description, "Daha sonra yazıldı.");
  assert.equal(form.guard.dirty, true);

  form.button("Kaydet ve önizle").onClick();
  // On the way to the preview nobody is asked about unsaved words.
  assert.equal(form.guard.dirty, false);
  await settled();
  assert.equal(form.guard.sent.get("version"), "5");
  assert.equal(form.did.at(-1), `go to: /admin/blog/${id}`);
});

test("a refused article stays in the form", async () => {
  const form = editor({}, { answer: new Error("Changed elsewhere.") });
  form.write({ title: "Yeni başlık" });
  form.button("Kaydet ve önizle").onClick();
  await settled();
  assert.equal(form.find("FormError").message, "Changed elsewhere.");
  assert.equal(form.fields().text.title, "Yeni başlık");
  assert.equal(form.guard.dirty, true);
  assert.equal(form.button("Kaydet ve önizle").disabled, false);
});

test("a new cover goes along once and is known by its address then", async () => {
  const coverImage = "/media/guides/yacht-bridge-v1.webp";
  const form = editor(
    {},
    {
      answer: () => ({
        article: article({
          version: 5,
          document: articleDocument({ coverImage }),
        }),
      }),
    },
  );
  const photo = new File(["a"], "a.jpg", { type: "image/jpeg" });
  form.find("PhotoField").onPreparing(true);
  assert.equal(form.button("Kaydet ve önizle").disabled, true);
  form.find("PhotoField").onPreparing(false);
  form.find("PhotoField").onChange(photo);
  assert.equal(form.guard.dirty, true);
  form.submit();
  await settled();
  assert.equal(form.guard.sent.get("cover").name, "a.jpg");
  // The server decides about the address; until then the old one stands.
  assert.equal(form.saved().coverImage, articleDocument().coverImage);
  assert.equal(form.find("PhotoField").photo, coverImage);
  assert.equal(form.guard.dirty, false);

  form.find("PhotoField").onChange("");
  form.submit();
  await settled();
  assert.equal(form.saved().coverImage, "");
});

test("the address follows the title until a reader knows it", () => {
  const document = onlyIn("tr", { title: "İlk gece vardiyanız" });
  document.slug = "ilk-gece-vardiyaniz";
  const form = editor({ state: "draft", publishedAt: null, document });
  form.write({ title: "Göcek’te ilk gün" });
  assert.equal(form.fields().address.slug, "gocek-te-ilk-gun");
  form.fields().address.onChange("ilk gün");
  form.write({ title: "Başka bir başlık" });
  assert.equal(form.fields().address.slug, "ilk gün");
  assert.equal(form.fields().address.fixed, false);

  const online = editor({ document });
  online.write({ title: "Göcek’te ilk gün" });
  assert.equal(online.fields().address.slug, "ilk-gece-vardiyaniz");
  assert.equal(online.fields().address.fixed, true);
});

test("the other language is offered, and can be taken out again", async () => {
  const form = editor({ document: onlyIn("tr") });
  assert.equal(form.fields().language, "tr");
  assert.equal(form.button("Türkçe metni kaldır"), undefined);
  form.find("Segments").onChange("en");
  assert.equal(form.fields(), undefined);
  assert.equal(form.find("EmptyState").title, "Bu yazının İngilizce metni yok");
  form.find("EmptyState").action.props.onClick();
  assert.equal(form.fields().language, "en");
  form.write({ title: "Your first night watch" });
  form.submit();
  await settled();
  assert.deepEqual(Object.keys(form.saved().content), ["en", "tr"]);

  form.button("İngilizce metni kaldır").onClick();
  await settled();
  assert.equal(form.fields().language, "tr");
  form.submit();
  await settled();
  assert.deepEqual(Object.keys(form.saved().content), ["tr"]);

  // An article opens in the language of the page, or in its only one.
  const english = editor({ document: onlyIn("en") });
  assert.equal(english.fields().language, "en");
});

test("a newer version is taken over unless something was written", () => {
  const newer = article({ version: 7, document: onlyIn("tr") });
  const idle = editor();
  idle.with({ article: newer });
  assert.equal(idle.guard.dirty, false);
  idle.find("Segments").onChange("en");
  assert.equal(idle.fields(), undefined);

  const busy = editor();
  busy.write({ title: "Yeni başlık" });
  busy.with({ article: newer });
  assert.equal(busy.fields().text.title, "Yeni başlık");
  // Saving it would be refused, so nobody loses anything unnoticed.
  busy.submit();
  assert.equal(busy.guard.sent.get("version"), "4");
});

test("a button leads to a page of BlueDeck, and an old one stays", () => {
  const changes = [];
  const { articleForm } = loadModule("app/lib/blogForm.ts");
  const fields = (ctaHref) => {
    const text = articleForm(articleDocument()).content.tr;
    return start(
      "[articleId]/edit/ArticleTextFields.tsx",
      "ArticleTextFields",
      {
        language: "tr",
        text: { ...text, ctaHref },
        address: { slug: "a", fixed: false, onChange() {} },
        onChange: (change) => changes.push(change),
      },
    );
  };
  const without = fields("");
  const choice = without.find("select", ({ value }) => value === "");
  const offered = (props) =>
    partsOf(props.children).map(({ props }) => props.value);
  assert.deepEqual(offered(choice), [
    "",
    "/features",
    "/profile",
    "/profile/cv",
    "/support",
    "/signup",
  ]);
  const labels = ({ parts }) =>
    parts()
      .filter(({ type }) => type.name === "Field")
      .map(({ props }) => props.label);
  assert.ok(!labels(without).includes("Düğmenin yazısı"));
  choice.onChange({ target: { value: "/features" } });
  assert.deepEqual(changes, [{ ctaHref: "/features" }]);

  const old = fields("/login?mode=signup&role=crew");
  assert.ok(labels(old).includes("Düğmenin yazısı"));
  assert.equal(
    offered(old.find("select", ({ value }) => value)).at(-1),
    "/login?mode=signup&role=crew",
  );
});

test("sections are added, moved and removed", async () => {
  const section = (name) => ({ id: name, title: name, text: "", points: "" });
  let sections = [section("a"), section("b"), section("c")];
  const props = { written: "tr", onChange: (next) => (sections = next) };
  const open = (options) =>
    start(
      "[articleId]/edit/SectionFields.tsx",
      "SectionFields",
      { ...props, sections },
      options,
    );
  const order = () => sections.map((one) => one.id).join("");
  const parts = open();
  const press = (label, { did, parts }) => {
    const row = parts()
      .filter(({ type }) => type.name === "CardSection")
      .flatMap(({ props }) => partsOf(props.actions))
      .find(({ props }) => props.label === label).props;
    if (row.disabled) return "disabled";
    const focused = [];
    const currentTarget = {
      matches: () => false,
      focus: () => focused.push(label),
    };
    row.onClick({ currentTarget });
    return [...did, ...focused];
  };
  assert.equal(press("1. bölümü yukarı taşı", parts), "disabled");
  assert.equal(press("3. bölümü aşağı taşı", parts), "disabled");
  // The same button can be pressed again and again.
  assert.deepEqual(press("1. bölümü aşağı taşı", parts), [
    "1. bölümü aşağı taşı",
  ]);
  assert.equal(order(), "bac");

  const careful = open({ agrees: false });
  press("2. bölümü kaldır", careful);
  await settled();
  assert.deepEqual(careful.did, ["asked: 2. bölüm kaldırılsın mı?"]);
  assert.equal(order(), "bac");
  press("2. bölümü kaldır", open());
  await settled();
  assert.equal(order(), "bc");

  open().button("Bölüm ekle").onClick();
  assert.equal(sections.length, 3);
  const [, , added] = sections;
  assert.deepEqual([added.title, added.text, added.points], ["", "", ""]);
  // An empty one goes without a question.
  const quick = open();
  press("3. bölümü kaldır", quick);
  await settled();
  assert.deepEqual([quick.did, order()], [[], "bc"]);

  sections = [section("a")];
  assert.equal(press("1. bölümü kaldır", open()), "disabled");
});
