import assert from "node:assert/strict";
import test from "node:test";
import { applicationRow, crew, memberRow } from "./helpers/jobs.mjs";
import { fakeDatabase, loadModule } from "./helpers/loadModule.mjs";
import { fileBehind, hoursOf, meaningOf } from "./helpers/photos.mjs";

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

const profileId = "40000000-0000-4000-8000-000000000001";
const somebodyElse = "40000000-0000-4000-8000-000000000009";
const { loadApplicationCandidateDetails, loadApplicationTeamMembers } =
  loadModule("app/lib/jobApplicationsServer.ts");

/** What was kept of the applicant when they applied. */
const kept = (name, more = {}) => ({
  candidate_snapshot: { profile: { bio: "" }, experience_years: 2 },
  media_snapshot: {
    avatar_source: `${profileId}/${name}.jpg`,
    gallery: [{ image_url: `${crew}/${name}-deck.jpg` }],
  },
  captured_at: "2026-12-01T10:00:00+00:00",
  expires_at: "2099-01-01T00:00:00Z",
  purged_at: null,
  ...more,
});

/** The photos a captain is given, in the list and on the application. */
async function photosOf({ member = kept("then"), snapshot, listed, fail }) {
  const row = applicationRow();
  const database = fakeDatabase(
    {
      job_application_team_members: [memberRow(member)],
      job_application_snapshots: snapshot
        ? [{ application_id: row.id, ...snapshot }]
        : [],
      crew_profiles: [],
    },
    {
      fail,
      onRpc: () => ({
        data: listed
          ? [
              {
                profile_id: profileId,
                user_id: crew,
                public_crew_id: "3A77719F",
                avatar_source: `${profileId}/today.jpg`,
                gallery: [{ image_url: `${profileId}/today-deck.jpg` }],
              },
            ]
          : [],
        error: null,
      }),
    },
  );
  const list = await loadApplicationTeamMembers(database, [row]);
  const details = await loadApplicationCandidateDetails(database, row);
  assert.deepEqual([list.ok, details.ok], [true, true]);
  return {
    small: list.members.get(row.id)[0].candidate.profilePhotoUrl,
    large: details.details.candidate.profilePhotoUrl,
    gallery: details.details.candidate.galleryPhotos,
  };
}
const files = ({ small, large, gallery }) =>
  [small, large, ...gallery].map((link) => link && fileBehind(link));

test("a captain sees the photos that came with the application", async () => {
  const photos = await photosOf({});
  const face = `crew-portfolio/${profileId}/then.jpg`;
  assert.deepEqual(files(photos), [
    face,
    face,
    `crew-portfolio/${crew}/then-deck.jpg`,
  ]);
  for (const link of [photos.small, photos.large, ...photos.gallery]) {
    // The applicant can take the application back.
    assert.ok(hoursOf(link) <= 2, link);
    assert.equal(meaningOf(link).open, false);
  }
});

test("whoever is in Find Crew is shown the way everybody sees them", async () => {
  const photos = await photosOf({ listed: true });
  const face = `crew-portfolio/${profileId}/today.jpg`;
  assert.deepEqual(files(photos), [
    face,
    face,
    `crew-portfolio/${profileId}/today-deck.jpg`,
  ]);
  assert.equal(meaningOf(photos.small).open, true);
});

test("a newer copy takes the place of an older one", async () => {
  const photos = await photosOf({ snapshot: kept("newer") });
  assert.equal(files(photos)[0], `crew-portfolio/${profileId}/newer.jpg`);
});

test("photos that are no longer kept, or somebody else's, are not shown", async () => {
  for (const member of [
    kept("then", { expires_at: "2026-01-01T00:00:00Z" }),
    kept("then", { purged_at: "2026-12-02T00:00:00Z" }),
    kept("then", {
      media_snapshot: {
        avatar_source: `${somebodyElse}/then.jpg`,
        gallery: [{ image_url: `${profileId}/../${somebodyElse}/deck.jpg` }],
      },
    }),
    // Someone who has deleted the account.
    kept("then", { member_user_id: crew, crew_profile_id: null }),
  ]) {
    const { small, large, gallery } = await photosOf({ member });
    assert.deepEqual([small, large, gallery], ["", "", []]);
  }
});
