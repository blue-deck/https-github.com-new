import assert from "node:assert/strict";
import test from "node:test";
import { daysFromNow, jobRow } from "./helpers/jobs.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const labels = loadModule("app/lib/jobLabels.ts");
const jobPosts = loadModule("app/lib/jobPosts.ts");
const { translatePhrase } = loadModule("app/lib/i18n.ts");
const {
  canWithdrawJobApplication,
  closedJobAvailability,
  jobApplicationStatuses,
} = loadModule("app/lib/jobApplications.ts");
const { employerJobPostFromRow } = loadModule("app/lib/jobPostsServer.ts");

const job = (change) => employerJobPostFromRow(jobRow(change));

test("every state has a name in both languages", () => {
  const states = ["draft", "published", ...jobPosts.jobClosureReasons];
  for (const [values, label] of [
    [states, labels.jobPostStateLabel],
    [jobApplicationStatuses, labels.employerApplicationLabel],
    [jobApplicationStatuses, labels.applicantApplicationLabel],
  ]) {
    for (const language of ["en", "tr"]) {
      const texts = values.map((value) => label(value, language).text);
      assert.ok(texts.every(Boolean));
      assert.equal(new Set(texts).size, texts.length, texts.join(", "));
    }
  }
  assert.equal(labels.jobAvailabilityLabel("active", "tr"), "");
  assert.equal(labels.jobAvailabilityLabel("filled", "tr"), "Pozisyon doldu");
});

test("an applicant is not told that BlueDeck took a job post down", () => {
  for (const reason of jobPosts.jobClosureReasons) {
    assert.equal(
      closedJobAvailability(reason),
      reason === "removed" ? "unavailable" : reason,
    );
  }
});

test("a job post is over at its hour, even before the clock has closed it", () => {
  assert.equal(jobPosts.jobPostState(job()), "published");
  assert.equal(
    jobPosts.jobPostState(job({ closes_at: daysFromNow(-0.001) })),
    "expired",
  );
  assert.equal(
    jobPosts.jobPostState(
      job({
        status: "closed",
        closure_reason: "filled",
        closed_at: daysFromNow(-1),
      }),
    ),
    "filled",
  );
  assert.equal(jobPosts.jobPostDaysLeft(job()), 20);
  assert.equal(
    jobPosts.jobPostDaysLeft(job({ closes_at: daysFromNow(0.2) })),
    1,
  );
});

test("an application can be taken back until somebody was hired", () => {
  assert.deepEqual(jobApplicationStatuses.filter(canWithdrawJobApplication), [
    "submitted",
    "reviewing",
    "shortlisted",
    "rejected",
  ]);
});

test("everything an employer can ask for has a Turkish name", () => {
  const same = [
    ...jobPosts.jobSkillOptions,
    ...jobPosts.jobCharacteristicOptions,
    ...jobPosts.jobCertificateOptions,
  ].filter((option) => translatePhrase(option, "tr") === option);
  // The official names of these papers are the same everywhere.
  assert.deepEqual(same, [
    "COLREG",
    "RYA Powerboat Level 2",
    "RYA Yachtmaster Offshore",
    "RYA Yachtmaster Ocean",
    "GMDSS GOC",
    "AEC 1",
    "AEC 2",
  ]);
  for (const visa of jobPosts.jobVisaOptions) {
    assert.match(jobPosts.formatJobVisa(visa, "tr"), /vizesi/, visa);
  }
});
