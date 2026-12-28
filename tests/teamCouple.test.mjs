import assert from "node:assert/strict";
import test from "node:test";
import {
  isTeamCoupleRelationshipId,
  isTeamCoupleVersion,
  maximumTeamCoupleCrewIdLength,
  normalizeTeamCoupleCrewId,
  parseTeamCoupleDashboard,
} from "../app/lib/teamCouple.ts";

const relationshipId = "11111111-1111-4111-8111-111111111111";
const secondRelationshipId = "22222222-2222-4222-8222-222222222222";

function person(overrides = {}) {
  return {
    relationshipId,
    version: 1,
    publicCrewId: "BD-CREW_01",
    fullName: "Ada Lovelace",
    currentPosition: "Chief Stewardess",
    accountRole: "crew",
    isAvailable: true,
    ...overrides,
  };
}

function invitation(overrides = {}) {
  return {
    ...person(),
    invitedAt: "2026-08-11T08:30:00+03:00",
    ...overrides,
  };
}

function dashboard(overrides = {}) {
  return {
    ownCrewId: "BD-OWNER_01",
    members: [person()],
    incomingInvites: [
      invitation({
        relationshipId: secondRelationshipId,
        publicCrewId: "BD-CAPTAIN_02",
        fullName: "Grace Hopper",
        currentPosition: "Captain",
        accountRole: "captain",
      }),
    ],
    outgoingInvites: [],
    ...overrides,
  };
}

test("normalizes bounded public Crew IDs and rejects unsafe identifiers", () => {
  assert.equal(maximumTeamCoupleCrewIdLength, 64);
  assert.equal(normalizeTeamCoupleCrewId("  bd-crew_01  "), "BD-CREW_01");
  assert.equal(normalizeTeamCoupleCrewId("A".repeat(64)), "A".repeat(64));

  for (const value of [
    "",
    "   ",
    "crew id",
    "crew@example.com",
    "../crew",
    "A".repeat(65),
    null,
    42,
  ]) {
    assert.equal(normalizeTeamCoupleCrewId(value), "");
  }

  assert.equal(isTeamCoupleRelationshipId(relationshipId), true);
  assert.equal(isTeamCoupleRelationshipId("not-a-relationship"), false);
  assert.equal(isTeamCoupleVersion(1), true);
  assert.equal(isTeamCoupleVersion(2_147_483_647), true);
  assert.equal(isTeamCoupleVersion(2_147_483_648), false);
  assert.equal(isTeamCoupleVersion(0), false);
  assert.equal(isTeamCoupleVersion(1.5), false);
  assert.equal(isTeamCoupleVersion("1"), false);
});

test("parses and normalizes everything about a couple or team", () => {
  const parsed = parseTeamCoupleDashboard([
    dashboard({ ownCrewId: " bd-owner_01 " }),
  ]);

  assert.deepEqual(parsed, {
    ownCrewId: "BD-OWNER_01",
    members: [person()],
    incomingInvites: [
      {
        ...invitation({
          relationshipId: secondRelationshipId,
          publicCrewId: "BD-CAPTAIN_02",
          fullName: "Grace Hopper",
          currentPosition: "Captain",
          accountRole: "captain",
        }),
        invitedAt: "2026-08-11T05:30:00.000Z",
      },
    ],
    outgoingInvites: [],
  });
});

test("shows nothing of an answer that makes no sense", () => {
  const invalidPayloads = [
    null,
    [],
    [dashboard(), dashboard()],
    dashboard({ ownCrewId: "not a crew id" }),
    dashboard({ members: null }),
    dashboard({ members: [person({ relationshipId: "bad-id" })] }),
    dashboard({ members: [person({ publicCrewId: "bad id" })] }),
    dashboard({ members: [person({ fullName: "" })] }),
    dashboard({ members: [person({ fullName: "N".repeat(121) })] }),
    dashboard({ members: [person({ version: 0 })] }),
    dashboard({ members: [person({ version: "1" })] }),
    dashboard({ members: [person({ isAvailable: "false" })] }),
    dashboard({ members: [person({ accountRole: "owner" })] }),
    dashboard({ incomingInvites: [invitation({ invitedAt: "not-a-date" })] }),
    dashboard({ outgoingInvites: [{}] }),
  ];

  for (const payload of invalidPayloads) {
    assert.equal(parseTeamCoupleDashboard(payload), null);
  }

  assert.equal(
    parseTeamCoupleDashboard(
      dashboard({ members: [person({ currentPosition: "R".repeat(121) })] }),
    )?.members[0]?.currentPosition,
    "",
  );
});

test("parses unavailable tombstones and counts Unicode code points", () => {
  const unicodeName = "🛟".repeat(120);
  const parsed = parseTeamCoupleDashboard(
    dashboard({
      members: [
        person({
          fullName: unicodeName,
          currentPosition: "",
        }),
        person({
          relationshipId: secondRelationshipId,
          publicCrewId: "UNAVAILABLE",
          fullName: "Unavailable crew",
          currentPosition: "",
          isAvailable: false,
          version: 7,
        }),
      ],
    }),
  );

  assert.equal(parsed?.members[0]?.fullName, unicodeName);
  assert.deepEqual(parsed?.members[1], {
    relationshipId: secondRelationshipId,
    version: 7,
    publicCrewId: "UNAVAILABLE",
    fullName: "Unavailable crew",
    currentPosition: "",
    accountRole: "crew",
    isAvailable: false,
  });
  assert.equal(
    parseTeamCoupleDashboard(
      dashboard({ members: [person({ fullName: "🛟".repeat(121) })] }),
    ),
    null,
  );
});

test("bounds every list of people before showing it", () => {
  const fiftyMembers = Array.from({ length: 50 }, () => person());
  const fiftyInvites = Array.from({ length: 50 }, () => invitation());

  assert.equal(
    parseTeamCoupleDashboard(
      dashboard({
        members: fiftyMembers,
        incomingInvites: fiftyInvites,
        outgoingInvites: fiftyInvites,
      }),
    )?.members.length,
    50,
  );
  assert.equal(
    parseTeamCoupleDashboard(
      dashboard({ members: [...fiftyMembers, person()] }),
    ),
    null,
  );
  assert.equal(
    parseTeamCoupleDashboard(
      dashboard({ incomingInvites: [...fiftyInvites, invitation()] }),
    ),
    null,
  );
  assert.equal(
    parseTeamCoupleDashboard(
      dashboard({ outgoingInvites: [...fiftyInvites, invitation()] }),
    ),
    null,
  );
});
