import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

test("every place in the app is searched the same way", async () => {
  const [filters, editor, basics, experience, field, combobox, places] =
    await Promise.all([
      source("app/[lang]/jobs/JobFilters.tsx"),
      source("app/[lang]/hiring/jobs/JobPostEditor.tsx"),
      source("app/[lang]/profile/BasicsDialog.tsx"),
      source("app/[lang]/profile/ExperienceDialog.tsx"),
      source("app/components/LocationField.tsx"),
      source("app/components/ui/useCombobox.ts"),
      source("app/lib/useLocationSuggestions.ts"),
    ]);

  for (const page of [filters, editor, basics, experience]) {
    assert.match(page, /<LocationField/);
  }
  assert.match(field, /useLocationSuggestions\(/);
  // One request after a pause, not one for every letter.
  assert.match(places, /https:\/\/geocoding-api\.open-meteo\.com\/v1\/search/);
  assert.match(places, /\}, 450\)/);
  assert.match(combobox, /"ArrowDown"/);
  assert.match(combobox, /"Enter"/);
  assert.match(combobox, /role: "combobox"/);
  assert.match(combobox, /role: "listbox"/);
});

test("published requirements remain searchable job data without structured filters", async () => {
  const [search, config] = await Promise.all([
    source("app/lib/publicJobSearch.ts"),
    source("app/lib/publicJobSearchConfig.ts"),
  ]);

  assert.doesNotMatch(search, /requiredCharacteristics: JobCharacteristic\[\]/);
  assert.doesNotMatch(search, /requiredCertificates: JobCertificate\[\]/);
  assert.doesNotMatch(search, /requiredVisas: JobVisa\[\]/);
  assert.doesNotMatch(
    search,
    /setList\(params, "(trait|certificate|visa|language)"/,
  );
  assert.doesNotMatch(search, /(smokerPolicies|visibleTattooPolicies):/);
  assert.doesNotMatch(search, /setList\(params, "(smoker|tattoo)"/);
  assert.doesNotMatch(search, /filters\.requiredVisas|taxonomy\.visas/);
  assert.doesNotMatch(config, /(smokerPolicies|visibleTattooPolicies):/);
  assert.doesNotMatch(config, /jobVisaOptions|\bvisas:/);

  const fingerprint = search.slice(
    search.indexOf("export async function publicJobSearchResultFingerprint"),
    search.indexOf("function publicJobSearchDocument"),
  );
  const keywordDocument = search.slice(
    search.indexOf("function publicJobSearchDocument"),
    search.indexOf("function keywordMatches"),
  );
  assert.match(fingerprint, /job\.requiredVisas/);
  assert.match(keywordDocument, /\.\.\.job\.requiredVisas/);
});

test("the use of a yacht has the same choices in the form and in the search", async () => {
  const [jobPosts, editor, config] = await Promise.all([
    source("app/lib/jobPosts.ts"),
    source("app/[lang]/hiring/jobs/JobPostEditor.tsx"),
    source("app/lib/publicJobSearchConfig.ts"),
  ]);

  assert.match(
    jobPosts,
    /export const jobYachtPrograms = \[\s*"private",\s*"charter",\s*"private_charter",?\s*\] as const/,
  );
  assert.match(jobPosts, /private: \{ en: "Private", tr: "Özel" \}/);
  assert.match(jobPosts, /charter: \{ en: "Charter", tr: "Charter" \}/);
  assert.match(
    jobPosts,
    /private_charter: \{ en: "Private & Charter", tr: "Özel & Charter" \}/,
  );
  assert.match(config, /yachtPrograms: jobYachtPrograms/);
  assert.match(editor, /jobYachtPrograms\.map\(\(program\) =>/);
  assert.match(editor, /formatJobYachtProgram\(program, language\)/);
});

test("required languages remain job data but are not a public job filter", async () => {
  const [search, config] = await Promise.all([
    source("app/lib/publicJobSearch.ts"),
    source("app/lib/publicJobSearchConfig.ts"),
  ]);

  assert.doesNotMatch(search, /requiredLanguages: JobRequiredLanguage\[\]/);
  assert.doesNotMatch(search, /filters\.requiredLanguages/);
  assert.doesNotMatch(search, /taxonomy\.requiredLanguages/);
  assert.doesNotMatch(search, /"language"/);
  assert.doesNotMatch(config, /jobRequiredLanguages|requiredLanguages/);

  const fingerprint = search.slice(
    search.indexOf("export async function publicJobSearchResultFingerprint"),
    search.indexOf("function publicJobSearchDocument"),
  );
  const keywordDocument = search.slice(
    search.indexOf("function publicJobSearchDocument"),
    search.indexOf("function keywordMatches"),
  );
  assert.match(fingerprint, /job\.requiredLanguages/);
  assert.match(keywordDocument, /\.\.\.job\.requiredLanguages/);
});

test("minimum yacht experience remains job data but is not a public job filter", async () => {
  const [search, config] = await Promise.all([
    source("app/lib/publicJobSearch.ts"),
    source("app/lib/publicJobSearchConfig.ts"),
  ]);

  assert.doesNotMatch(search, /minimumYachtExperiences/);
  assert.doesNotMatch(search, /"minimumExperience"/);
  assert.doesNotMatch(
    config,
    /jobMinimumYachtExperiences|minimumYachtExperiences/,
  );
  assert.match(search, /job\.minimumYachtExperience/);
});

test("Find Jobs and the job form share currencies", async () => {
  const [editor, config] = await Promise.all([
    source("app/[lang]/hiring/jobs/JobPostEditor.tsx"),
    source("app/lib/publicJobSearchConfig.ts"),
  ]);

  assert.match(editor, /jobSalaryCurrencyOptions\.map\(\(currency\) =>/);
  assert.match(config, /salaryCurrencies: jobSalaryCurrencyOptions/);
  assert.doesNotMatch(config, /\bjobSalaryCurrencies\b/);
});

test("Find Jobs and the job form share salary periods", async () => {
  const [editor, config] = await Promise.all([
    source("app/[lang]/hiring/jobs/JobPostEditor.tsx"),
    source("app/lib/publicJobSearchConfig.ts"),
  ]);

  assert.match(editor, /jobSalaryPeriods\.map\(\(period\) =>/);
  assert.match(editor, /formatJobSalaryPeriod\(period, language\)/);
  assert.match(config, /salaryPeriods: jobSalaryPeriods/);
});

test("yacht brand remains job data but is not exposed as a public job filter", async () => {
  const search = await source("app/lib/publicJobSearch.ts");

  assert.doesNotMatch(search, /yachtBrand: string;/);
  assert.doesNotMatch(search, /setText\(params, "yachtBrand"/);
});

test("Team/Couple stays a binary filter while Any listings match either choice", async () => {
  const [detail, search, config] = await Promise.all([
    source("app/[lang]/jobs/[id]/JobPage.tsx"),
    source("app/lib/publicJobSearch.ts"),
    source("app/lib/publicJobSearchConfig.ts"),
  ]);

  assert.match(search, /return value === "any" \|\| includesSelected\(selected, value\)/);
  assert.match(
    config,
    /candidateTypes: jobCandidateTypes\.filter\(\(value\) => value !== "any"\)/,
  );
  assert.match(detail, /label: c\.teamCouple/);
  assert.match(
    detail,
    /formatJobTeamCoupleAnswer\(job\.candidateType, language\)/,
  );
  assert.doesNotMatch(detail, /individualCandidate/);
});

test("server scan uses a keyset, current activity, batched authority, and result-state binding", async () => {
  const server = await source("app/lib/publicJobSearchServer.ts");

  assert.match(server, /applyScanKeyset\(query, scanAfter\)/);
  assert.doesNotMatch(server, /\.range\(scannedRows/);
  assert.match(server, /\.gt\("closes_at", activeAt\)/);
  assert.match(server, /Promise\.all\([\s\S]*?currentPublicJobPostIds/);
  assert.match(server, /publicJobSearchResultFingerprint\(matches\)/);
  assert.match(server, /expectedResultFingerprint !== resultFingerprint/);
  assert.match(server, /status: 400/);
});

test("the use of a yacht is part of what a list of job posts gets", async () => {
  const [jobPosts, jobPostsServer, search, searchServer] = await Promise.all([
    source("app/lib/jobPosts.ts"),
    source("app/lib/jobPostsServer.ts"),
    source("app/lib/publicJobSearch.ts"),
    source("app/lib/publicJobSearchServer.ts"),
  ]);

  const publicCard = jobPosts.slice(
    jobPosts.indexOf("export type PublicJobCard"),
    jobPosts.indexOf("export type EmployerJobPost"),
  );
  assert.match(publicCard, /\| "yachtProgram"/);
  assert.match(jobPostsServer, /publicJobCardSelect[\s\S]*?yacht_program/);

  const cardMapping = searchServer.slice(
    searchServer.indexOf("function publicJobCardFromPost"),
    searchServer.indexOf("async function derivePublicJobCursorKey"),
  );
  assert.match(cardMapping, /yachtProgram: job\.yachtProgram/);

  const fingerprint = search.slice(
    search.indexOf("export async function publicJobSearchResultFingerprint"),
    search.indexOf("function publicJobSearchDocument"),
  );
  assert.match(fingerprint, /job\.yachtProgram/);
});

test("expensive job searches are IP limited and always return no-store responses", async () => {
  const route = await source("app/api/jobs/route.ts");

  assert.match(route, /getClientIp\(request\)/);
  assert.match(
    route,
    /consumeRequestRateLimit\([\s\S]*?120,[\s\S]*?10 \* 60 \* 1_000/,
  );
  assert.match(route, /status[^]*?429|,\s*429,/);
  assert.match(route, /"Retry-After"/);
  assert.match(route, /"Cache-Control", "no-store, max-age=0"/);
});
