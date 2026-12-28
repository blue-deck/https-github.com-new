import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { buttons, drawing, readable, signedIn } from "./helpers/drawing.mjs";
import { jobForm, jobRow } from "./helpers/jobs.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

const {
  emptyJobPostForm,
  jobPostFormFrom,
  jobPostFormProblems,
  jobPostPayload,
} = loadModule("app/lib/jobPostForm.ts");
const { employerJobPostFromRow, parseJobPostMutation } = loadModule(
  "app/lib/jobPostsServer.ts",
);

const stored = (change) => employerJobPostFromRow(jobRow(change));
const complete = { ...jobPostFormFrom(stored()) };

function page(job, { language = "en", yachts = [] } = {}) {
  return drawing({ language, account: signedIn("captain") }).draw(
    "app/[lang]/hiring/jobs/JobPostEditor.tsx",
    "JobPostEditor",
    { job, yachts },
  );
}

/** The field with this name, up to the next one. */
function field(html, label) {
  const start = html.indexOf(`>${label}`);
  assert.ok(start >= 0, `no field "${label}"`);
  const next = html.indexOf("<label", start);
  return html.slice(start, next < 0 ? undefined : next);
}

const chosen = (html) =>
  readable(html.match(/<option [^>]*selected=""[^>]*>[^<]*<\/option>/)[0]);

test("a draft needs three details, a post that goes online the rest as well", () => {
  assert.deepEqual(jobPostFormProblems(emptyJobPostForm, "draft"), [
    "position",
    "employmentType",
    "location",
  ]);
  assert.deepEqual(jobPostFormProblems(emptyJobPostForm, "published"), [
    "position",
    "employmentType",
    "location",
    "startDate",
    "salaryAmount",
    "yachtType",
    "yachtLength",
    "description",
  ]);
  assert.deepEqual(jobPostFormProblems(complete, "published"), []);
});

test("numbers and long texts are checked where they were typed", () => {
  const problems = (change, status = "draft") =>
    jobPostFormProblems({ ...complete, ...change }, status);
  assert.deepEqual(problems({ salaryAmount: "0" }), ["salaryAmount"]);
  assert.deepEqual(problems({ salaryAmount: "" }), []);
  assert.deepEqual(problems({ yachtLength: "1000" }), ["yachtLength"]);
  assert.deepEqual(problems({ yachtLength: "45,5" }), []);
  assert.deepEqual(problems({ yachtBuildYear: "1799" }), ["yachtBuildYear"]);
  assert.deepEqual(problems({ crewMemberCount: "201" }), ["crewMemberCount"]);
  assert.deepEqual(problems({ benefits: "a\n".repeat(21) }), ["benefits"]);
  assert.deepEqual(problems({ benefits: "a".repeat(321) }), ["benefits"]);
  assert.deepEqual(problems({ description: "Short" }, "published"), [
    "description",
  ]);
});

test("a stored job post goes through the form without losing anything", () => {
  assert.deepEqual(jobPostPayload(complete, "published"), jobForm());
  for (const change of [
    { yacht_program: null, yacht_brand: null, yacht_flag_country_code: null },
    { salary_period: "day", salary_currency: "USD" },
    { yacht_length: 147.5, yacht_length_unit: "ft" },
    { candidate_type: "couple", smoker_policy: "non_smoker" },
  ]) {
    const job = stored(change);
    assert.ok(job, JSON.stringify(change));
    const again = parseJobPostMutation(
      jobPostPayload(jobPostFormFrom(job), "published"),
      "create",
    );
    assert.equal(again.ok, true, again.error);
    const { yachtProgram, salaryPeriod, yachtLength, candidateType } =
      again.data;
    assert.deepEqual(
      [yachtProgram, salaryPeriod, yachtLength, candidateType],
      [job.yachtProgram, job.salary.period, job.yachtLength, job.candidateType],
    );
  }
});

test("whatever the form lets through is accepted by the server", () => {
  const minimum = {
    ...emptyJobPostForm,
    position: "Deckhand",
    employmentType: "seasonal",
    location: "Bodrum, Türkiye",
  };
  const forms = [
    [minimum, "draft"],
    [
      {
        ...minimum,
        startDate: "2031-05-01",
        salaryAmount: "1.000.000",
        yachtType: "sailing_yacht",
        yachtLength: "999",
        yachtBuildYear: "1800",
        crewMemberCount: "200",
        description: "d".repeat(60),
        benefits: Array.from({ length: 20 }, () => "b".repeat(320)).join("\n"),
      },
      "published",
    ],
  ];
  for (const [form, status] of forms) {
    assert.deepEqual(jobPostFormProblems(form, status), []);
    const parsed = parseJobPostMutation(jobPostPayload(form, status), "create");
    assert.equal(parsed.ok, true, parsed.error);
  }
});

test("a new job post opens without a guess about the job", () => {
  const html = page(null);
  for (const label of ["Position", "Employment", "Type"]) {
    assert.equal(chosen(field(html, label)), "Select", label);
  }
  for (const label of [
    "Yacht experience",
    "Person or couple",
    "Smoking",
    "Visible tattoos",
  ]) {
    assert.equal(chosen(field(html, label)), "No preference", label);
  }
  assert.deepEqual(buttons(html).slice(-2), [
    "Save as draft",
    "Publish job post",
  ]);
  // Nothing is marked in red before the member tried to save.
  assert.doesNotMatch(html, /data-invalid="true"|role="alert"[^>]*>[^<]/);
});

test("the form asks for the job, the yacht, the person and the text", () => {
  for (const [language, titles] of [
    ["en", ["The job", "The yacht", "Who you are looking for", "Description"]],
    ["tr", ["İş", "Yat", "Aradığınız kişi", "Açıklama"]],
  ]) {
    const headings = [
      ...page(null, { language }).matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g),
    ].map(([, title]) => readable(title));
    assert.deepEqual(headings, titles);
  }
});

test("the salary is one field with its currency and its period", () => {
  const salary = field(page(stored()), "Salary");
  const controls = [
    ...salary.matchAll(
      /<(input|select)\b[^>]*?(?:aria-label="([^"]*)")?[^>]*>/g,
    ),
  ].map(([control, kind]) => [
    kind,
    control.match(/aria-label="([^"]*)"/)?.[1] || "",
  ]);
  assert.deepEqual(controls, [
    ["input", ""],
    ["select", "Currency"],
    ["select", "per"],
  ]);
  assert.match(salary, /inputMode="numeric"/i);
  assert.match(salary, /value="3,500"/);
});

test("a post that is online is saved, a draft can also be published", () => {
  assert.deepEqual(buttons(page(stored())).slice(-1), ["Save changes"]);
  assert.doesNotMatch(readable(page(stored())), /Save as draft|Publish job/);
  const draft = stored({
    status: "draft",
    published_at: null,
    closes_at: null,
  });
  assert.deepEqual(buttons(page(draft, { language: "tr" })).slice(-2), [
    "Taslak olarak kaydet",
    "İlanı yayınla",
  ]);
});

test("details a member already gave are visible at once", () => {
  const openGroups = (job) =>
    [...page(job).matchAll(/<details\b([^>]*)>/g)].map(([, attributes]) =>
      attributes.includes("open"),
    );
  assert.deepEqual(openGroups(null), [false, false]);
  assert.deepEqual(openGroups(stored()), [true, false]);
  assert.deepEqual(openGroups(stored({ required_visas: ["Schengen Visa"] })), [
    true,
    true,
  ]);
});

test("an own yacht can fill in its details without naming it in the post", () => {
  const yachts = [
    {
      id: "20000000-0000-4000-8000-000000000001",
      name: "M/Y Aurora",
      yachtType: "motor_yacht",
      model: "Benetti",
      crewSize: 7,
      flag: "Malta",
      photoUrl: "",
    },
  ];
  assert.match(
    readable(page(null, { yachts })),
    /Fill in from my yachts .*M\/Y Aurora The name of the yacht does not appear/,
  );
  assert.doesNotMatch(readable(page(null)), /my yachts/);
});

test("Any is a persisted candidate type and the database default", async () => {
  const migration = await source(
    "supabase/migrations/20260821105637_allow_any_job_candidate_type.sql",
  );
  const { jobCandidateTypes } = loadModule("app/lib/jobPosts.ts");
  assert.deepEqual(
    [...jobCandidateTypes],
    ["any", "individual", "team", "couple"],
  );
  assert.match(migration, /alter column candidate_type set default 'any'/);
});

test("the use of the yacht stays as it was when a request does not name it", () => {
  const { jobPostMutationColumns } = loadModule("app/lib/jobPostsServer.ts");
  const { yachtProgram, ...older } = jobForm();
  assert.equal(yachtProgram, "private");
  const update = parseJobPostMutation({ ...older, version: 3 }, "update");
  assert.equal(update.ok, true, update.error);
  assert.equal("yacht_program" in jobPostMutationColumns(update.data), false);
  const create = parseJobPostMutation(older, "create");
  assert.equal(jobPostMutationColumns(create.data).yacht_program, null);
});
