import assert from "node:assert/strict";
import test from "node:test";
import {
  applicationId,
  applicationRow,
  captain,
  crew,
  daysFromNow,
  jobId,
  jobRow,
  stranger,
} from "./helpers/jobs.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const jobApplication = "app/api/jobs/[id]/application/route.ts";
const myApplications = "app/api/applications/route.ts";
const teammate = stranger;

const quiet = (t) => t.mock.method(console, "error", () => {});
const refused = (code) => ({ data: null, error: { code, message: code } });

/** A person of a team, the way the database describes them. */
const person = (change = {}) => ({
  relationshipId: "80000000-0000-4000-8000-000000000001",
  version: 1,
  publicCrewId: "55DF22F1",
  fullName: "Elif Şahin Kaya",
  currentPosition: "Stewardess",
  accountRole: "crew",
  isAvailable: true,
  ...change,
});

/**
 * One job post with one application by `crew`, sent together with `teammate`
 * when `team` is on.
 */
function applied({
  job = {},
  application = {},
  team = false,
  roles = {},
  people = [],
  answers = {},
} = {}) {
  const row = applicationRow({
    application_mode: team ? "team_couple" : "individual",
    ...application,
  });
  const members = [crew, ...(team ? [teammate] : [])];
  const accountRole = (userId) =>
    roles[userId] || (userId === captain ? "captain" : "crew");
  return fakeDatabase(
    {
      job_posts: [jobRow(job)],
      job_applications: [row],
      job_application_team_members: members.map((userId) => ({
        application_id: row.id,
        member_user_id: userId,
      })),
      profiles: [],
      marketplace_entitlements: [captain, crew, stranger].map((userId) => ({
        user_id: userId,
        account_role: accountRole(userId),
        posting_status: "enabled",
        plan_code: "free",
        entitlement_source: "self_service",
      })),
    },
    {
      onRpc: (name, { p_actor_user_id: actor }) => {
        if (name in answers) return answers[name];
        const data = {
          bluedeck_current_job_application_membership:
            row.status !== "withdrawn" && members.includes(actor)
              ? [{ application_id: row.id, is_primary: actor === crew }]
              : [],
          bluedeck_can_apply_to_job: actor !== captain,
          bluedeck_team_couple_dashboard: {
            ownCrewId: "3A77719F",
            members: people,
            incomingInvites: [],
            outgoingInvites: [],
          },
        }[name];
        return { data: data ?? null, error: null };
      },
    },
  );
}

async function ask(path, method, database, { userId = crew, body } = {}) {
  const response = await loadModule(path, {
    ...signedInMocks(database),
    "next/server": { NextResponse: Response },
  })[method](memberRequest(method, { userId, body }), {
    params: Promise.resolve({ id: jobId }),
  });
  return [response.status, await response.json()];
}

test("only the sender of a team application reads its note", async () => {
  const database = applied({ team: true });
  const note = "I can start in May.";

  const [, own] = await ask(jobApplication, "GET", database);
  assert.deepEqual([own.application.coverNote, own.canWithdraw], [note, true]);
  const [, other] = await ask(jobApplication, "GET", database, {
    userId: teammate,
  });
  assert.equal(other.application.id, applicationId);
  assert.deepEqual(
    [other.application.coverNote, other.canWithdraw],
    ["", false],
  );
  assert.doesNotMatch(JSON.stringify(other), /start in May/);

  const [, ownList] = await ask(myApplications, "GET", database);
  const [, otherList] = await ask(myApplications, "GET", database, {
    userId: teammate,
  });
  assert.deepEqual(
    [ownList, otherList].map(({ applications: [application] }) => [
      application.isOwn,
      application.coverNote,
      application.job.position,
    ]),
    [
      [true, note, "Stewardess"],
      [false, "", "Stewardess"],
    ],
  );
  assert.doesNotMatch(JSON.stringify(otherList), /start in May/);
});

test("a withdrawn application makes room for a new one", async () => {
  const [status, answer] = await ask(
    jobApplication,
    "GET",
    applied({ application: { status: "withdrawn" } }),
  );
  assert.equal(status, 200);
  assert.deepEqual(
    [answer.application, answer.canWithdraw, answer.eligible],
    [null, false, true],
  );
  // The member still finds it in their own list.
  const [, list] = await ask(
    myApplications,
    "GET",
    applied({ application: { status: "withdrawn" } }),
  );
  assert.deepEqual(
    list.applications.map(({ status: state }) => state),
    ["withdrawn"],
  );
});

test("an employer sees that the job post is their own", async () => {
  const [, own] = await ask(jobApplication, "GET", applied(), {
    userId: captain,
  });
  assert.deepEqual(
    [own.ownJob, own.eligible, own.role],
    [true, false, "captain"],
  );
  const [, other] = await ask(jobApplication, "GET", applied());
  assert.deepEqual([other.ownJob, other.role], [false, "crew"]);
});

test("a team can be chosen when the job post allows one", async () => {
  const options = async (candidateType) => {
    const [, answer] = await ask(
      jobApplication,
      "GET",
      applied({
        job: { candidate_type: candidateType },
        people: [
          person(),
          person({
            relationshipId: "80000000-0000-4000-8000-000000000002",
            publicCrewId: "FDF6528E",
            fullName: "Jo Miller",
            isAvailable: false,
          }),
        ],
      }),
    );
    return [
      answer.teamApplicationAllowed,
      answer.teamMembers.map(({ fullName }) => fullName),
    ];
  };
  for (const candidateType of ["any", "team", "couple"]) {
    assert.deepEqual(await options(candidateType), [true, ["Elif Şahin Kaya"]]);
  }
  assert.deepEqual(await options("individual"), [false, []]);
});

test("withdrawing needs the version on the screen and an open application", async (t) => {
  quiet(t);
  const withdraw = async (body, options = {}, userId = crew) => {
    const database = applied(options);
    const [status, answer] = await ask(jobApplication, "PATCH", database, {
      userId,
      body,
    });
    return {
      status,
      answer,
      asked: database.rpcs.filter(
        ({ name }) => name === "bluedeck_withdraw_job_application",
      ),
    };
  };
  const done = {
    bluedeck_withdraw_job_application: {
      data: [applicationRow({ status: "withdrawn", version: 2 })],
      error: null,
    },
  };

  for (const status of ["submitted", "reviewing", "shortlisted", "rejected"]) {
    const result = await withdraw(
      { action: "withdraw", version: 1 },
      { application: { status }, answers: done },
    );
    assert.equal(result.status, 200, status);
    assert.equal(result.answer.application.status, "withdrawn");
    assert.deepEqual(result.asked[0].args, {
      p_application_id: applicationId,
      p_applicant_user_id: crew,
      p_expected_version: 1,
    });
  }
  // A job post that has closed meanwhile changes nothing about that.
  const late = await withdraw(
    { action: "withdraw", version: 1 },
    {
      job: {
        status: "closed",
        closure_reason: "expired",
        closed_at: daysFromNow(-1),
      },
      answers: done,
    },
  );
  assert.equal(late.status, 200);

  for (const [body, options, userId, status] of [
    [
      { action: "withdraw", version: 1 },
      { application: { status: "hired" } },
      crew,
      409,
    ],
    [{ action: "withdraw", version: 2 }, {}, crew, 409],
    [{ action: "withdraw" }, {}, crew, 400],
    [{ action: "hire", version: 1 }, {}, crew, 400],
    [{ action: "withdraw", version: 1, status: "hired" }, {}, crew, 400],
    // Neither the teammate nor the employer withdraws somebody's application.
    [{ action: "withdraw", version: 1 }, { team: true }, teammate, 404],
    [{ action: "withdraw", version: 1 }, {}, captain, 404],
    [
      { action: "withdraw", version: 1 },
      { application: { status: "withdrawn" } },
      crew,
      404,
    ],
  ]) {
    const result = await withdraw(body, { ...options, answers: done }, userId);
    assert.deepEqual([result.status, result.asked], [status, []]);
  }

  const changed = await withdraw(
    { action: "withdraw", version: 1 },
    { answers: { bluedeck_withdraw_job_application: refused("40001") } },
  );
  assert.equal(changed.status, 409);
});

test("without the own team everybody still applies alone", async (t) => {
  const noted = quiet(t);
  const read = async (code, userId) => {
    const database = applied({
      job: { candidate_type: "any" },
      application: { status: "withdrawn" },
      answers: { bluedeck_team_couple_dashboard: refused(code) },
    });
    const [status, { teamMembers }] = await ask(
      jobApplication,
      "GET",
      database,
      { userId },
    );
    return [status, teamMembers, noted.mock.callCount()];
  };
  // Whoever only posts jobs has no team; that is no fault to write down.
  assert.deepEqual(await read("42501", captain), [200, [], 0]);
  assert.deepEqual(await read("XX000", crew), [200, [], 1]);
});

test("what keeps an application from being sent is said in words", async (t) => {
  quiet(t);
  const send = async (answer, body = { coverNote: "Hello" }) => {
    const database = applied({
      answers: { bluedeck_submit_job_application_v2: answer },
    });
    const [status, result] = await ask(jobApplication, "POST", database, {
      body,
    });
    return [status, result.error || result.application.status];
  };
  assert.deepEqual(await send({ data: [applicationRow()], error: null }), [
    201,
    "submitted",
  ]);
  for (const [code, status, words] of [
    ["23505", 409, /already applied/],
    ["42501", 403, /not accepting applications/],
    ["54000", 429, /limit has been reached/],
    ["22023", 400, /does not take joint applications/],
    ["BD010", 400, /Some words are not allowed/],
    ["XX000", 500, /could not be submitted/],
  ]) {
    const [answered, error] = await send(refused(code));
    assert.equal(answered, status, code);
    assert.match(error, words);
  }
  const [tooLong] = await send(null, { coverNote: "a".repeat(2_001) });
  assert.equal(tooLong, 400);

  const [employer, answer] = await ask(jobApplication, "POST", applied(), {
    userId: captain,
    body: { coverNote: "" },
  });
  assert.equal(employer, 403);
  assert.match(answer.error, /Crew and Captain/);
});

test("the own list tells what became of the job post", async () => {
  const availability = async (job) => {
    const [, { applications }] = await ask(
      myApplications,
      "GET",
      applied({ job }),
    );
    return applications[0].job.jobAvailability;
  };
  const closed = (reason) => ({
    status: "closed",
    closure_reason: reason,
    closed_at: daysFromNow(-1),
  });
  assert.equal(await availability({}), "active");
  assert.equal(await availability({ closes_at: daysFromNow(-1) }), "expired");
  assert.equal(await availability(closed("filled")), "filled");
  assert.equal(await availability(closed("cancelled")), "cancelled");
  // Why BlueDeck took a post down is between BlueDeck and the employer.
  assert.equal(await availability(closed("removed")), "unavailable");

  // An account that only hires has no applications of its own.
  const database = applied({ roles: { [stranger]: "management" } });
  const [, hiring] = await ask(myApplications, "GET", database, {
    userId: stranger,
  });
  assert.deepEqual([hiring.eligible, hiring.applications], [false, []]);
  assert.equal(
    (await ask(myApplications, "GET", database, { userId: "" }))[0],
    401,
  );
});
