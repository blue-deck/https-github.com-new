import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { loadModule } from "./helpers/loadModule.mjs";

// BlueDeck keeps what members choose and what the server answers in English.
// These tests make sure that nobody who reads Turkish meets one of them.

const lib = (name) => loadModule(`app/lib/${name}.ts`);
const { turkishWords } = lib("turkishWords");
const { turkishMessages } = lib("turkishMessages");
const { translatePhrase } = lib("i18n");
const { answerText } = loadModule("app/lib/failureText.ts", {
  "app/lib/memberApi.ts": {},
});

const papers = lib("crewCertificates").certificateCatalog;
const profile = lib("crewProfile");
const discovery = lib("crewDiscovery");
const jobs = lib("jobPosts");
const search = lib("crewSearch");

const certificates = [
  ...papers.flatMap(({ items }) => items),
  ...jobs.jobCertificateOptions,
  ...jobs.jobVisaOptions,
];
const choices = [
  ...lib("yachtOperations").yachtPositionTitles,
  ...papers.map(({ category }) => category),
  ...profile.crewYachtTypes,
  ...profile.crewYachtPrograms,
  ...profile.crewWorkPreferences,
  ...profile.crewLanguageOptions,
  ...profile.crewLanguageLevels,
  ...jobs.jobRequiredLanguages,
  ...jobs.jobSkillOptions,
  ...jobs.jobCharacteristicOptions,
  ...discovery.crewAvailabilityStatuses,
  ...discovery.crewEmploymentTypes,
  ...discovery.crewPreferredLocations,
  ...search.crewGenderOptions,
  ...search.crewMaritalStatuses,
  ...search.crewYesNoOptions,
];

/** The choices without a Turkish name of their own, each of them once. */
const same = (list) =>
  [...new Set(list)].filter((word) => translatePhrase(word, "tr") === word);

test("everything a member can choose has a Turkish name", () => {
  assert.deepEqual(same(choices), [
    // Said the same way on Turkish yachts.
    "Staff Captain",
    "Purser",
    "Gulet",
    "Charter",
    "Refit",
    // Lengths, written by crewChoiceLabel.
    "8m-20m",
    "20m-40m",
    "40m-60m",
    "60m+",
    "COLREG",
  ]);
  for (const word of choices) assert.equal(translatePhrase(word, "en"), word);
});

test("only the official name of a paper stays English", () => {
  // Papers that carry the letters of whoever issues them, such as RYA or MCA.
  const lettered = /\b[A-Z]{2,}\b/;
  assert.deepEqual(
    same(certificates).filter((name) => !lettered.test(name)),
    [
      "Chief Mate Yachts",
      "Efficient Deckhand",
      "Boatmaster Licence",
      "Approved Engine Course",
      "Small Vessel Second Engineer",
      "Small Vessel Chief Engineer",
      "Y4 Engineer",
      "Y3 Engineer",
      "Y2 Engineer",
      "Y1 Engineer",
      "Barista",
      "Australian Maritime Crew Visa (Subclass 988)",
    ],
  );
});

test("no name is kept that nobody can meet", () => {
  // No longer offered, but still in profiles written before.
  const earlier = ["Management", "Yacht crew", "Medical & Other", "Other"];
  const known = new Set([...choices, ...certificates, ...earlier]);
  const unknown = Object.keys(turkishWords).filter((word) => !known.has(word));
  assert.deepEqual(unknown, []);
  for (const [word, turkish] of Object.entries(turkishWords)) {
    assert.ok(turkish && turkish !== word, word);
  }
});

/** The sentences the server answers with, and where each of them stands. */
function answersOfTheServer() {
  const answers = new Map();
  const composed = [];
  const files = globSync("app/{api,lib}/**/*.ts").filter(
    (file) =>
      !/\/(?:turkish\w+|\w*Texts|countryList|imoCrewListLayout)\.ts$/.test(
        file,
      ) &&
      // Asked by the clock of the database, never by a person.
      !file.startsWith("app/api/maintenance/") &&
      // Only pages opened before December 2026 still ask here.
      !file.startsWith("app/api/crew-profile/"),
  );
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.ES2022,
      true,
    );
    const visit = (node) => {
      if (
        (ts.isStringLiteral(node) ||
          ts.isNoSubstitutionTemplateLiteral(node)) &&
        /^[A-Z0-9].*\s.*[.!?]$/.test(node.text) &&
        isAnswer(node)
      ) {
        answers.set(node.text, file);
      }
      if (
        ts.isTemplateExpression(node) &&
        /^(?:[A-Z]|$)/.test(node.head.text) &&
        /\w[.!?]$/.test(node.templateSpans.at(-1).literal.text) &&
        isAnswer(node)
      ) {
        composed.push(`${file}: ${node.getText()}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return { answers, composed };
}

/** Not a text that already comes in both languages or that only a log reads. */
function isAnswer(node) {
  for (let at = node.parent; at; at = at.parent) {
    if (
      ts.isPropertyAssignment(at) &&
      ["en", "tr", "hint"].includes(at.name.getText())
    ) {
      return false;
    }
    if (
      ts.isConditionalExpression(at) &&
      /=== "(?:tr|en)"/.test(at.condition.getText())
    ) {
      return false;
    }
    if (
      ts.isFunctionLike(at) &&
      at.parameters.some(({ name }) => name.getText() === "language")
    ) {
      return false;
    }
    if (ts.isNewExpression(at) && at.expression.getText() === "Error") {
      return false;
    }
    if (
      ts.isCallExpression(at) &&
      /^(?:console\.|note|logFailure)/.test(at.expression.getText())
    ) {
      return false;
    }
  }
  return true;
}

test("every answer of the server is there in Turkish, and no other", () => {
  const { answers, composed } = answersOfTheServer();
  // Nobody could look up a sentence that is put together.
  assert.deepEqual(composed, []);
  // The rule above still finds them.
  assert.ok(answers.size > 250, `${answers.size}`);
  const missing = [...answers]
    .filter(([text]) => !Object.hasOwn(turkishMessages, text))
    // Only the server itself reads these two.
    .filter(([text]) => !text.startsWith("Invalid job post authority re"))
    .map(([text, file]) => `${file}: ${text}`);
  assert.deepEqual(missing, []);
  const stale = Object.keys(turkishMessages).filter(
    (text) => !answers.has(text),
  );
  assert.deepEqual(stale, []);
  for (const [text, turkish] of Object.entries(turkishMessages)) {
    assert.ok(turkish && turkish !== text, text);
    assert.equal(answerText(text, "tr"), turkish);
    assert.equal(answerText(text, "en"), text);
  }
});

test("a word that nobody foresaw stays as it is", () => {
  for (const word of ["", "toString", "constructor", "Kaptan Köşkü"]) {
    assert.equal(translatePhrase(word, "tr"), word);
    assert.equal(answerText(word, "tr"), word);
  }
});

test("Turkish texts speak of the crew in one way", () => {
  const texts = Object.values({ ...turkishWords, ...turkishMessages });
  for (const text of texts) {
    assert.doesNotMatch(text, /personel|\bcrew (?!ID)/i, text);
    // A straight apostrophe is a mistake in Turkish typography.
    assert.doesNotMatch(text, /'/, text);
    assert.doesNotMatch(text, /\s{2}|^\s|\s$/, text);
  }
});
