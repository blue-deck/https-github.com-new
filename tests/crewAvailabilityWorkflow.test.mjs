import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  applicantAvailabilityStatus,
  crewDirectoryAvailabilityStatuses,
  isCrewVisibleInDirectory,
  parseCrewDiscoverySettings,
  writeCrewDiscoverySettings,
} from "../app/lib/crewDiscovery.ts";

const notesWith = (availabilityStatus) =>
  writeCrewDiscoverySettings("", {
    ...parseCrewDiscoverySettings(""),
    availabilityStatus,
  });

test("Find Crew lists every member except those who chose Not available", async () => {
  assert.equal(isCrewVisibleInDirectory(parseCrewDiscoverySettings("")), true);
  assert.equal(
    isCrewVisibleInDirectory(
      parseCrewDiscoverySettings(notesWith("Not available")),
    ),
    false,
  );

  const source = await readFile(
    new URL("../app/lib/findCrewData.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /pageRows\.filter\(\(row\) =>\s*isCrewVisibleInDirectory\(parseCrewDiscoverySettings\(text\(row\.notes\)\)\)/,
  );
  assert.match(
    source,
    /export async function loadEligiblePublicCrewContext\([\s\S]*?return context\?\.listed \? context : null;/,
  );
  // A profile the administrator took down is not listed either.
  assert.match(
    source,
    /listed: isCrewVisibleInDirectory\(discovery\) && takenDown\.data !== true/,
  );
  assert.doesNotMatch(source, /hasSavedDiscoverySettings/);
});

test("an employer sees the availability the applicant chose", () => {
  for (const status of crewDirectoryAvailabilityStatuses) {
    assert.equal(
      applicantAvailabilityStatus({
        currentNotes: notesWith(status),
        notesAtApplication: notesWith("Available"),
      }),
      status,
    );
  }

  // Today's choice wins over the one stored with the application.
  assert.equal(
    applicantAvailabilityStatus({
      currentNotes: notesWith("Not available"),
      notesAtApplication: notesWith("Available"),
    }),
    "Not available",
  );
  // A member who was already hidden when applying is open to this role.
  assert.equal(
    applicantAvailabilityStatus({
      currentNotes: notesWith("Not available"),
      notesAtApplication: notesWith("Not available"),
    }),
    "Open to offers",
  );
  // An older application may have no readable profile left.
  assert.equal(
    applicantAvailabilityStatus({
      currentNotes: null,
      notesAtApplication: notesWith("Open to offers"),
    }),
    "Open to offers",
  );
});

test("applying never changes the member's own availability", async () => {
  const applicationRoute = await readFile(
    new URL("../app/api/jobs/[id]/application/route.ts", import.meta.url),
    "utf8",
  );

  assert.match(applicationRoute, /bluedeck_submit_job_application_v2/);
  assert.doesNotMatch(applicationRoute, /\.from\("crew_profiles"\)/);
  assert.doesNotMatch(applicationRoute, /availabilityStatus|Not available/);
});

test("directory migration defaults missing values without rewriting private notes", async () => {
  const migration = await readFile(
    new URL(
      "../supabase/migrations/20260826152655_default_available_directory_visibility.sql",
      import.meta.url,
    ),
    "utf8",
  );

  assert.match(
    migration,
    /create or replace function private\.bluedeck_crew_availability_status/,
  );
  assert.match(migration, /when 'Currently employed' then 'Not available'/);
  assert.match(migration, /else 'Available'/);
  assert.equal(
    migration.match(
      /private\.bluedeck_crew_availability_status\(profile\.notes\) <>/g,
    )?.length,
    2,
  );
  assert.doesNotMatch(migration, /update public\.crew_profiles/);
  assert.match(migration, /security definer/g);
  assert.match(migration, /set search_path = pg_catalog, public, private/g);
});
