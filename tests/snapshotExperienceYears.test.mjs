import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { otherWorkExperienceMarker, snapshotExperienceYears } from "../app/lib/crewExperience.ts";

const yacht = { yacht_type: "provided", start_date: "2019-01-01" };

test("a stored minimum of one year is ignored without dated yacht experience", () => {
  assert.equal(snapshotExperienceYears(1, []), 0);
  assert.equal(snapshotExperienceYears(1, [{ yacht_type: "provided", start_date: null }]), 0);
  assert.equal(snapshotExperienceYears(1, [{ yacht_type: otherWorkExperienceMarker, start_date: "2019-01-01" }]), 0);
});

test("stored years are kept for candidates with dated yacht experience", () => {
  assert.equal(snapshotExperienceYears(7, [yacht]), 7);
  assert.equal(snapshotExperienceYears(1, [yacht]), 1);
  assert.equal(snapshotExperienceYears("7", [yacht]), 0);
});

test("the employer application details use the corrected value", () => {
  const server = readFileSync(new URL("../app/lib/jobApplicationsServer.ts", import.meta.url), "utf8");
  assert.match(server, /experienceYears: snapshotExperienceYears\(\s*candidate\.experience_years,\s*experiences,/);
});
