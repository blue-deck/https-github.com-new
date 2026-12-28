import assert from "node:assert/strict";
import test from "node:test";
import {
  applicationId,
  applicationRow,
  captain,
  daysFromNow,
  jobForm,
  jobId,
  jobRow,
  memberRow,
  postingAccount,
  stranger,
} from "./helpers/jobs.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const posts = "app/api/employer/job-posts/route.ts";
const post = "app/api/employer/job-posts/[id]/route.ts";
const applications = "app/api/employer/job-posts/[id]/applications/route.ts";
const application =
  "app/api/employer/job-posts/[id]/applications/[applicationId]/route.ts";
const copyId = "50000000-0000-4000-8000-000000000009";

const quiet = (t) => t.mock.method(console, "error", () => {});

/** The database of an employer with one job post, and what it was asked. */
function hiring({
  rows = [jobRow()],
  sent = [],
  account = {},
  answers = {},
  ...options
} = {}) {
  return fakeDatabase(
    {
      job_posts: rows,
      job_applications: sent,
      marketplace_entitlements: [
        {
          ...postingAccount(captain, account),
          plan_code: "free",
          entitlement_source: "self_service",
        },
      ],
      profiles: [],
    },
    {
      defaults: { job_posts: storedJobPost },
      onRpc: (name, values) => {
        if (name in answers) {
          const answer = answers[name];
          return typeof answer === "function" ? answer(values) : answer;
        }
        return {
          data: [
            "bluedeck_can_publish_jobs",
            "bluedeck_can_manage_job",
          ].includes(name)
            ? true
            : null,
          error: null,
        };
      },
      ...options,
    },
  );
}

/** What the database adds to a new job post. */
function storedJobPost({ status }) {
  return jobRow({
    version: 1,
    ...(status === "draft" ? { published_at: null, closes_at: null } : {}),
  });
}

async function ask(
  path,
  method,
  database,
  { userId = captain, body, query, id = jobId, application: wanted } = {},
) {
  database.renewed = [];
  const response = await loadModule(path, {
    ...signedInMocks(database),
    "next/server": { NextResponse: Response },
    "next/cache": { revalidatePath: (page) => database.renewed.push(page) },
  })[method](memberRequest(method, { userId, body, query }), {
    params: Promise.resolve({ id, applicationId: wanted || applicationId }),
  });
  return { status: response.status, ...(await response.json()) };
}

const refused = (code, message = code) => ({
  data: null,
  error: { code, message },
});

test("a job post and its applications answer their own employer only", async () => {
  const requests = [
    [post, "GET"],
    [post, "PATCH", { body: { ...jobForm(), version: 3 } }],
    [post, "POST", { body: { action: "copy", copyId } }],
    [post, "POST", { body: { action: "close", reason: "filled", version: 3 } }],
    [post, "DELETE", { query: "?version=3" }],
    [applications, "GET"],
    [application, "GET"],
    [application, "PATCH", { body: { status: "hired", version: 1 } }],
  ];
  for (const [path, method, options] of requests) {
    const name = `${method} ${path}`;
    const tryAs = async (change) => {
      const database = hiring({ sent: [applicationRow()] });
      const answer = await ask(path, method, database, {
        ...options,
        ...change,
      });
      const changed = database.rpcs.filter(
        ({ name: called }) =>
          ![
            "bluedeck_can_manage_job",
            "bluedeck_job_applications_page",
          ].includes(called),
      );
      assert.deepEqual([database.writes, changed], [[], []], name);
      assert.equal(answer.ok, false, name);
      return answer.status;
    };
    assert.equal(await tryAs({ userId: "" }), 401, name);
    assert.equal(await tryAs({ userId: stranger }), 404, name);
    assert.equal(await tryAs({ id: "not-a-job" }), 404, name);
  }
});

test("the list carries the number of applications and works without it", async (t) => {
  quiet(t);
  const list = (counts) =>
    ask(
      posts,
      "GET",
      hiring({
        rows: [
          jobRow(),
          jobRow({
            id: copyId,
            status: "draft",
            published_at: null,
            closes_at: null,
          }),
          jobRow({ id: stranger, created_by: stranger }),
        ],
        answers: { bluedeck_job_application_counts: counts },
      }),
    );

  const complete = await list({
    data: [
      { job_post_id: jobId, application_count: 4, new_application_count: 1 },
    ],
    error: null,
  });
  assert.deepEqual(
    complete.jobs.map((job) => [job.id, job.status]),
    [
      [jobId, "published"],
      [copyId, "draft"],
    ],
  );
  assert.deepEqual(complete.applications, { [jobId]: { total: 4, fresh: 1 } });
  assert.equal(complete.capabilities.canPostJobs, true);

  const withoutNumbers = await list(refused("57014"));
  assert.equal(withoutNumbers.jobs.length, 2);
  assert.equal(withoutNumbers.applications, null);
});

test("creating the same job post twice never makes two", async () => {
  const database = hiring({ rows: [] });
  const create = (values) =>
    ask(posts, "POST", database, { body: { id: copyId, ...jobForm(values) } });

  const first = await create({ status: "draft" });
  assert.deepEqual([first.status, first.job.id], [201, copyId]);
  // The answer got lost, and the member corrected the place meanwhile.
  const second = await create({ status: "draft", location: "Bodrum, Türkiye" });
  assert.deepEqual(
    [second.status, second.job.id, second.job.location],
    [201, copyId, "Bodrum, Türkiye"],
  );
  const stored = await ask(post, "GET", database, { id: copyId });
  assert.equal(stored.job.location, "Bodrum, Türkiye");
  assert.equal(
    database.writes.filter(({ kind }) => kind === "insert").length,
    1,
  );

  // Once it was changed on its own page, an old request changes nothing.
  const changed = hiring({ rows: [jobRow({ id: copyId, version: 2 })] });
  const late = await ask(posts, "POST", changed, {
    body: { id: copyId, ...jobForm() },
  });
  assert.deepEqual([late.status, late.code], [409, "stale"]);
  assert.deepEqual(changed.writes, []);
});

test("a new job post belongs to the account that sends it", async () => {
  const database = hiring({ rows: [] });
  const { status } = await ask(posts, "POST", database, { body: jobForm() });
  assert.equal(status, 201);
  const [row] = database.writes[0].rows;
  assert.deepEqual([row.created_by, row.updated_by], [captain, captain]);
  assert.match(row.id, /^[0-9a-f-]{36}$/);

  for (const body of [
    { ...jobForm(), created_by: stranger },
    { ...jobForm(), id: "mine" },
    { ...jobForm(), position: "Pirate" },
  ]) {
    const answer = await ask(posts, "POST", database, { body });
    assert.equal(answer.status, 400);
  }
  assert.equal(database.writes.length, 1);
});

test("an account that may not post jobs creates and copies none", async () => {
  for (const [change, publisher] of [
    [{ posting_status: "suspended", suspension_reason: "test" }, true],
    [{ account_role: "crew" }, false],
  ]) {
    const database = hiring({
      account: change,
      answers: { bluedeck_can_publish_jobs: { data: publisher, error: null } },
    });
    const create = await ask(posts, "POST", database, { body: jobForm() });
    const copy = await ask(post, "POST", database, {
      body: { action: "copy", copyId },
    });
    for (const answer of [create, copy]) {
      assert.deepEqual(
        [answer.status, answer.code],
        [403, "posting_unavailable"],
      );
    }
    assert.deepEqual(database.writes, []);
  }
});

test("a change needs the version the member was looking at", async () => {
  const database = hiring();
  const save = (version) =>
    ask(post, "PATCH", database, {
      body: { ...jobForm({ location: "Antalya, Türkiye" }), version },
    });
  const late = await save(2);
  assert.deepEqual([late.status, late.code], [409, "stale"]);
  const saved = await save(3);
  assert.deepEqual(
    [saved.status, saved.job.location],
    [200, "Antalya, Türkiye"],
  );
  assert.equal((await save(undefined)).status, 400);
});

test("a copy is a draft without the date that has passed", async () => {
  const past = daysFromNow(-3).slice(0, 10);
  for (const [startDate, expected] of [
    ["2031-05-01", "2031-05-01"],
    [past, null],
  ]) {
    const database = hiring({
      rows: [
        jobRow({
          status: "closed",
          closure_reason: "filled",
          closed_at: daysFromNow(-1),
          start_date: startDate,
        }),
      ],
    });
    const copy = () =>
      ask(post, "POST", database, { body: { action: "copy", copyId } });
    const made = await copy();
    assert.equal(made.status, 201);
    assert.deepEqual(
      [made.job.id, made.job.status, made.job.startDate, made.job.salary.min],
      [copyId, "draft", expected, 3500],
    );
    // Pressing the button again leads to the same copy.
    const again = await copy();
    assert.deepEqual([again.status, again.job.id], [200, copyId]);
    assert.equal(database.writes.length, 1);
  }
  const itself = await ask(post, "POST", hiring(), {
    body: { action: "copy", copyId: jobId },
  });
  assert.equal(itself.status, 400);
});

test("extending and closing name the post, the version and the reason", async () => {
  const change = async (body, answer = { data: [jobRow()], error: null }) => {
    const database = hiring({
      answers: {
        bluedeck_extend_job_post: answer,
        bluedeck_close_job_post: answer,
      },
    });
    const result = await ask(post, "POST", database, { body });
    return { ...result, asked: database.rpcs };
  };
  const common = { p_actor_user_id: captain, p_job_post_id: jobId };

  const extended = await change({ action: "extend", version: 3 });
  assert.equal(extended.status, 200);
  assert.deepEqual(extended.asked, [
    {
      name: "bluedeck_extend_job_post",
      args: { ...common, p_expected_version: 3 },
    },
  ]);
  const closed = await change({
    action: "close",
    version: 3,
    reason: "filled",
  });
  assert.deepEqual(closed.asked, [
    {
      name: "bluedeck_close_job_post",
      args: { ...common, p_expected_version: 3, p_reason: "filled" },
    },
  ]);

  for (const body of [
    { action: "extend" },
    { action: "close", version: 3 },
    { action: "close", version: 3, reason: "expired" },
    { action: "publish", version: 3 },
    {},
  ]) {
    const answer = await change(body);
    assert.deepEqual([answer.status, answer.asked], [400, []]);
  }

  for (const [error, status, code] of [
    [refused("40001"), 409, "stale"],
    [refused("42501"), 403, "posting_unavailable"],
    [refused("23514"), 409, "not_possible"],
  ]) {
    const answer = await change({ action: "extend", version: 3 }, error);
    assert.deepEqual([answer.status, answer.code], [status, code]);
  }
});

test("the home page follows a post that goes online, changes or ends", async () => {
  const done = { data: [jobRow()], error: null };
  const change = async (path, method, body, answer = done) => {
    const database = hiring({
      rows: path === posts ? [] : [jobRow()],
      answers: {
        bluedeck_extend_job_post: answer,
        bluedeck_close_job_post: answer,
      },
    });
    const { ok } = await ask(path, method, database, { body });
    return [ok, database.renewed];
  };
  const close = { action: "close", version: 3, reason: "filled" };
  for (const request of [
    [posts, "POST", jobForm()],
    [post, "PATCH", { ...jobForm(), version: 3 }],
    [post, "POST", { action: "extend", version: 3 }],
    [post, "POST", close],
  ]) {
    assert.deepEqual(await change(...request), [true, ["/[lang]"]]);
  }
  for (const request of [
    [posts, "POST", { ...jobForm(), position: "Pirate" }],
    [post, "PATCH", { ...jobForm(), version: 2 }],
    [post, "POST", close, refused("40001")],
  ]) {
    assert.deepEqual(await change(...request), [false, []]);
  }
});

test("limits of the database come back as something the member can act on", async (t) => {
  quiet(t);
  const { jobPostChangeFailure } = loadModule("app/lib/employerJobsServer.ts", {
    ...signedInMocks(hiring()),
    "next/server": { NextResponse: Response },
  });
  const answerTo = async (code, message = "") => {
    const response = jobPostChangeFailure({ code, message }, {});
    const { error, code: name } = await response.json();
    return [response.status, name, error];
  };
  assert.deepEqual(await answerTo("54000", "Too many posts within 24 hours"), [
    429,
    "daily_limit",
    "You can create up to 20 job posts a day. Please continue tomorrow.",
  ]);
  assert.deepEqual(
    (await answerTo("54000", "Accounts can retain at most 250 posts")).slice(
      0,
      2,
    ),
    [409, "post_limit"],
  );
  assert.deepEqual((await answerTo("54000", "published")).slice(0, 2), [
    409,
    "published_limit",
  ]);
  assert.deepEqual(
    (await answerTo("23514", "Published job posts require a place")).slice(
      0,
      2,
    ),
    [400, "incomplete"],
  );
  assert.deepEqual((await answerTo("BD010", "secret detail")).slice(0, 2), [
    400,
    "refused_words",
  ]);
  assert.deepEqual(await answerTo("XX000", "secret detail"), [
    500,
    "failed",
    "The job post could not be saved. Please try again.",
  ]);
});

test("only a post nobody applied to can be deleted", async () => {
  const closed = {
    status: "closed",
    closure_reason: "cancelled",
    closed_at: daysFromNow(-1),
  };
  const deletable = async (row, sent = []) =>
    (await ask(post, "GET", hiring({ rows: [jobRow(row)], sent }))).deletable;
  assert.equal(await deletable({}), false);
  assert.equal(await deletable(closed), true);
  assert.equal(
    await deletable(closed, [applicationRow({ status: "withdrawn" })]),
    false,
    "whoever withdrew still has the post in their own list",
  );

  const remove = async (query, answer = { data: true, error: null }) => {
    const database = hiring({
      rows: [jobRow(closed)],
      answers: { bluedeck_delete_job_post: answer },
    });
    const result = await ask(post, "DELETE", database, { query });
    return [result.status, result.code, database.rpcs.length];
  };
  assert.deepEqual(await remove("?version=3"), [200, undefined, 1]);
  assert.deepEqual(await remove(""), [400, "invalid_request", 0]);
  assert.deepEqual(
    await remove(
      "?version=3",
      refused(
        "23514",
        "A published job post, or one with applications, cannot be deleted.",
      ),
    ),
    [409, "not_possible", 1],
  );
});

test("applications are read page by page and group by group", async () => {
  const page = (change = {}) => ({
    data: {
      total: 1,
      counts: { submitted: 1 },
      rows: [applicationRow()],
      has_more: false,
      ...change,
    },
    error: null,
  });
  const members = [memberRow()];
  const list = async (query, answer = page()) => {
    const database = fakeDatabase(
      { job_posts: [jobRow()], job_application_team_members: members },
      { onRpc: () => answer },
    );
    const result = await ask(applications, "GET", database, { query });
    return { ...result, asked: database.rpcs[0]?.args };
  };

  const first = await list("");
  assert.equal(first.status, 200);
  assert.deepEqual(
    [first.total, first.counts, first.nextCursor],
    [1, { submitted: 1 }, null],
  );
  assert.equal(first.applications[0].candidate.displayName, "Mert Işık");
  assert.deepEqual(
    [
      first.asked.p_actor_user_id,
      first.asked.p_status,
      first.asked.p_before_id,
    ],
    [captain, null, null],
  );

  const submittedAt = "2026-12-20T10:00:00.123456+00:00";
  const more = await list(
    "?status=reviewing",
    page({
      has_more: true,
      rows: [applicationRow({ submitted_at: submittedAt })],
    }),
  );
  assert.equal(more.asked.p_status, "reviewing");
  assert.equal(more.nextCursor, `${applicationId}_${submittedAt}`);
  const next = await list(`?cursor=${encodeURIComponent(more.nextCursor)}`);
  // The exact moment counts, down to the microsecond.
  assert.deepEqual(
    [next.asked.p_before_id, next.asked.p_before_submitted_at],
    [applicationId, submittedAt],
  );

  for (const query of [
    "?status=withdrawn",
    "?cursor=1",
    `?cursor=${applicationId}_soon`,
  ]) {
    assert.equal((await list(query)).status, 400, query);
  }
  const paused = await list("", refused("42501"));
  assert.deepEqual([paused.status, paused.code], [403, "posting_unavailable"]);
});

test("a decision needs a known status and the version on the screen", async (t) => {
  quiet(t);
  const decide = async (body, answer, sent = [applicationRow()]) => {
    const database = hiring({
      sent,
      answers: { bluedeck_update_job_application_status: answer },
    });
    const result = await ask(application, "PATCH", database, { body });
    return {
      ...result,
      asked: database.rpcs.filter(
        ({ name }) => name === "bluedeck_update_job_application_status",
      ),
    };
  };
  const done = (change) => ({ data: [applicationRow(change)], error: null });

  const hired = await decide(
    { status: "hired", version: 1 },
    done({ status: "hired", version: 2 }),
  );
  // The HTTP status and the new status share a name in this helper.
  assert.deepEqual([hired.ok, hired.status, hired.version], [true, "hired", 2]);
  assert.deepEqual(hired.asked[0].args, {
    p_application_id: applicationId,
    p_publisher_user_id: captain,
    p_status: "hired",
    p_expected_version: 1,
  });

  for (const body of [
    { status: "withdrawn", version: 1 },
    { status: "hired" },
    { status: "hired", version: "1" },
  ]) {
    const answer = await decide(body, done({}));
    assert.deepEqual([answer.code, answer.asked], ["invalid_request", []]);
  }
  for (const [code, name] of [
    ["40001", "stale"],
    ["23514", "details_deleted"],
    ["42501", "posting_unavailable"],
  ]) {
    const answer = await decide(
      { status: "reviewing", version: 1 },
      refused(code),
    );
    assert.equal(answer.code, name);
  }

  // A withdrawn application is gone for the employer.
  const gone = await decide({ status: "hired", version: 1 }, done({}), [
    applicationRow({ status: "withdrawn" }),
  ]);
  assert.deepEqual([gone.code, gone.asked], ["application_not_found", []]);
});
