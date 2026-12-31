import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("both languages of the legal pages say the same and match the product", () => {
  const privacy = loadModule("app/[lang]/privacy/content.ts").privacyContent;
  const terms = loadModule("app/[lang]/terms/content.ts").termsContent;
  const deletion = loadModule(
    "app/[lang]/account-deletion/content.ts",
  ).accountDeletionContent;
  for (const content of [privacy, terms, deletion]) {
    const outline = (language) =>
      content[language].sections.map((section) => [
        section.id,
        section.paragraphs.length,
        section.bullets?.length || 0,
        section.steps?.length || 0,
        section.link?.href,
        Boolean(section.closing),
      ]);
    assert.deepEqual(outline("tr"), outline("en"));
    const texts = JSON.stringify(content);
    assert.doesNotMatch(texts, /Contract Studio|contracts|sözleşmeler/i);
    assert.doesNotMatch(texts, /public Crew CV/i);
  }
});

test("the current legal version is one the database accepts", () => {
  const { privacyPolicyVersion, termsOfUseVersion } = loadModule(
    "app/lib/legalPolicies.ts",
  );
  assert.equal(privacyPolicyVersion, termsOfUseVersion);
  const migrations = readdirSync(
    new URL("../supabase/migrations/", import.meta.url),
  )
    .filter((name) => name >= "20261228090000")
    .map((name) => read(`supabase/migrations/${name}`))
    .join("\n");
  assert.equal(
    privacyPolicyVersion,
    [...migrations.matchAll(/\('(\d{4}-\d{2}-\d{2})', true\)/g)].at(-1)[1],
    "the newest version of private.bluedeck_legal_versions is the one in use",
  );
});
