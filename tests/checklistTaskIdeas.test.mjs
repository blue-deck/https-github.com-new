import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const { checklistTaskIdeas } = loadModule("app/lib/checklistTaskIdeas.ts");
const { checklistTaskCategories } = loadModule("app/lib/yachtOperations.ts");
const { searchText } = loadModule("app/lib/searchText.ts");
const { giveUpLink, steadyLink } = loadModule("app/lib/steadyLinks.ts");

test("a search finds words without their accents", () => {
  assert.equal(searchText("  GÜVERTE  Işıkları "), "guverte isiklari");
  assert.equal(searchText("İskele"), searchText("iskele"));
  assert.equal(searchText("Şamandıra"), "samandira");
  assert.equal(searchText("Résumé"), "resume");
});

test("every kind of work offers tasks in both languages", () => {
  for (const { id } of checklistTaskCategories) {
    for (const [language, letters] of [
      ["en", "abcdefghijklmnoprstuvw"],
      ["tr", "abcdefghiklmnoprstuvyz"],
    ]) {
      const found = [...letters].flatMap((letter) =>
        checklistTaskIdeas(letter, id, language, 100),
      );
      assert.ok(
        new Set(found).size >= 15,
        `${id} has too few tasks (${language})`,
      );
    }
  }
});

test("suggestions follow what is typed", () => {
  assert.deepEqual(checklistTaskIdeas("", "deck", "tr"), []);
  assert.deepEqual(checklistTaskIdeas("  ", "deck", "tr"), []);
  assert.deepEqual(checklistTaskIdeas("deck", "unknown", "en"), []);

  const washing = checklistTaskIdeas("wash dow", "deck", "en");
  assert.deepEqual(washing, ["Wash down the exterior decks"]);
  assert.deepEqual(
    checklistTaskIdeas("wash down the exterior decks", "deck", "en"),
    [],
    "what is typed already is not offered again",
  );
  const turkish = checklistTaskIdeas("guverte", "deck", "tr", 20);
  assert.ok(turkish.length > 1);
  for (const task of turkish) assert.match(searchText(task), /\bguverte/);
  assert.ok(checklistTaskIdeas("k", "deck", "tr").length <= 4);

  const checks = checklistTaskIdeas("check", "deck", "en", 50);
  const beginnings = checks.map((task) => /^check/i.test(task));
  assert.ok(
    beginnings.indexOf(false) === -1 ||
      !beginnings.slice(beginnings.indexOf(false)).includes(true),
    "tasks that begin with the typed word come first",
  );
});

test("a photo keeps its link while that link works", (t) => {
  let now = Date.parse("2026-12-27T08:00:00Z");
  t.mock.method(Date, "now", () => now);
  const link = (key, file = "a.jpg") =>
    `https://files.example/${file}?token=${key}`;
  assert.equal(steadyLink(link("first")), link("first"));
  now += 44 * 60_000;
  assert.equal(steadyLink(link("second")), link("first"));
  assert.equal(steadyLink(link("other", "b.jpg")), link("other", "b.jpg"));
  now += 60_000;
  assert.equal(steadyLink(link("third")), link("third"));
  assert.equal(steadyLink("/logo.png"), "/logo.png");
  assert.equal(steadyLink(""), "");
});

test("a photo that did not come is tried under the next link", () => {
  const link = (key) => `https://files.example/e.jpg?token=${key}`;
  assert.equal(steadyLink(link("first")), link("first"));
  giveUpLink(link("first"));
  // The page is drawn again with what it knows, then it is brought up to date.
  assert.equal(steadyLink(link("first")), link("first"));
  assert.equal(steadyLink(link("second")), link("second"));
  assert.equal(steadyLink(link("third")), link("second"));
  // An old photo that fails late changes nothing for the new one.
  giveUpLink(link("first"));
  giveUpLink("");
  assert.equal(steadyLink(link("third")), link("second"));
});

test("a link that was kept from an earlier visit gives way when it has ended", (t) => {
  const now = Date.parse("2026-12-27T08:00:00Z");
  t.mock.method(Date, "now", () => now);
  const link = (minutes, file) => {
    const facts = { url: file, exp: Math.floor(now / 1_000) + minutes * 60 };
    const middle = Buffer.from(JSON.stringify(facts)).toString("base64url");
    return `https://files.example/${file}?token=head.${middle}.seal`;
  };
  assert.equal(steadyLink(link(-300, "c.jpg")), link(-300, "c.jpg"));
  assert.equal(steadyLink(link(60, "c.jpg")), link(60, "c.jpg"));
  // One that ends in a few minutes is not used for a photo that may be opened
  // again in a while.
  assert.equal(steadyLink(link(10, "d.jpg")), link(10, "d.jpg"));
  assert.equal(steadyLink(link(60, "d.jpg")), link(60, "d.jpg"));
  assert.equal(steadyLink(link(61, "d.jpg")), link(60, "d.jpg"));
});
