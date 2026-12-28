import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const member = "11111111-1111-4111-8111-111111111111";
const conversationId = "20000000-0000-4000-8000-00000000000a";
const applicationId = "30000000-0000-4000-8000-00000000000b";
const partnerId = "40000000-0000-4000-8000-00000000000c";
const blockId = "50000000-0000-4000-8000-00000000000d";
const reportId = "60000000-0000-4000-8000-00000000000e";
const key = "70000000-0000-4000-8000-00000000000f";
const administrator = { app_metadata: { bluedeck_admin: true } };

const found = (data) => ({ data, error: null });
const refused = (code) => ({
  data: null,
  error: { code, message: "Private database details" },
});
const quiet = (t) => t.mock.method(console, "error", () => {});

/** One of the addresses, with what the database answers to each function. */
function open(path, answers = {}, account) {
  const database = fakeDatabase(
    {},
    { onRpc: (name) => answers[name] || found(null) },
  );
  const renewed = [];
  const route = loadModule(`app/api/${path}/route.ts`, {
    ...signedInMocks(database, account),
    "next/cache": { revalidatePath: (page) => renewed.push(page) },
  });
  return async (method, { userId = member, query, body } = {}, params = {}) => {
    database.rpcs.length = 0;
    renewed.length = 0;
    const response = await route[method](
      memberRequest(method, { userId, query, body }),
      { params: Promise.resolve(params) },
    );
    assert.match(response.headers.get("cache-control"), /private.*no-store/);
    const text = await response.text();
    assert.doesNotMatch(text, /Private database/);
    return {
      status: response.status,
      calls: [...database.rpcs],
      renewed: [...renewed],
      ...JSON.parse(text),
    };
  };
}

const conversation = { conversationId };
const captain = { kind: "captain", id: conversationId };
const readsConversation = "messages/[conversationId]";

test("messages, blocks and reports are for members only", async () => {
  for (const [path, method, body, params] of [
    ["messages", "GET"],
    ["messages", "POST", captain],
    [readsConversation, "GET", undefined, conversation],
    [readsConversation, "POST", { text: "Hello", key }, conversation],
    [readsConversation, "PATCH", { readUpTo: 1 }, conversation],
    [readsConversation, "DELETE", undefined, conversation],
    ["blocks", "GET"],
    ["blocks", "POST", captain],
    ["blocks/[blockId]", "DELETE", undefined, { blockId }],
    ["reports", "POST", { ...captain, reason: "spam" }],
    ["admin/reports", "GET"],
    ["admin/overview", "GET"],
    [
      "admin/reports/[reportId]",
      "PATCH",
      { decision: "no_problem" },
      { reportId },
    ],
  ]) {
    const name = `${method} ${path}`;
    const answer = await open(path)(method, { userId: "", body }, params);
    assert.equal(answer.status, 401, name);
    assert.equal(answer.code, "login_required", name);
    assert.deepEqual(answer.calls, [], name);
  }
});

test("a page names what it shows, the database finds the person", async () => {
  const subjects = [
    [{ kind: "crew", id: " 3a77719f " }, ["crew", "3A77719F", null]],
    [
      { kind: "job", id: conversationId.toUpperCase() },
      ["job", conversationId, null],
    ],
    [
      { kind: "application", id: applicationId, memberId: partnerId },
      ["application", applicationId, partnerId],
    ],
  ];
  const wrong = [
    { kind: "account", id: conversationId },
    { kind: "crew", id: "../3A77719F" },
    { kind: "job", id: "3A77719F" },
    { kind: "conversation" },
    { kind: "application", id: applicationId, memberId: "partner" },
  ];
  const opened = found({ ok: true, conversationId, blockId });
  for (const [path, called, more = {}] of [
    ["messages", "bluedeck_open_conversation"],
    ["blocks", "bluedeck_block_member"],
    ["reports", "bluedeck_report_member", { reason: "spam" }],
  ]) {
    const ask = open(path, { [called]: opened });
    for (const [subject, [kind, id, memberId]] of subjects) {
      const answer = await ask("POST", { body: { ...subject, ...more } });
      assert.equal(answer.status, 200, path);
      const [{ name, args }] = answer.calls;
      assert.equal(name, called);
      assert.equal(args.p_user_id, member);
      assert.deepEqual(
        [args.p_kind, args.p_subject_id, args.p_member_id],
        [kind, id, memberId],
      );
    }
    for (const subject of wrong) {
      const answer = await ask("POST", { body: { ...subject, ...more } });
      assert.equal(answer.status, 400, JSON.stringify(subject));
      assert.deepEqual(answer.calls, []);
    }
  }
});

test("a refusal says why, and what can be done", async (t) => {
  quiet(t);
  const why = async (path, called, reason, more = {}) => {
    const answer = await open(path, {
      [called]: found({ ok: false, reason }),
    })("POST", { body: { ...captain, ...more } });
    return [answer.status, answer.code, answer.error];
  };
  const conversations = ["messages", "bluedeck_open_conversation"];
  for (const [reason, status] of [
    ["not_found", 404],
    ["yourself", 400],
    ["blocked", 409],
    ["unavailable", 409],
    ["too_many", 429],
  ]) {
    const [answered, code] = await why(...conversations, reason);
    assert.deepEqual([answered, code], [status, reason]);
  }
  assert.match((await why(...conversations, "too_many"))[2], /tomorrow/);
  assert.match(
    (await why("blocks", "bluedeck_block_member", "too_many"))[2],
    /Remove a block/,
  );
  assert.match(
    (
      await why("reports", "bluedeck_report_member", "too_many", {
        reason: "spam",
      })
    )[2],
    /support page/,
  );
  // A reason nobody knows is a failure of BlueDeck, not of the member.
  assert.equal((await why(...conversations, "strange"))[0], 500);

  for (const [code, status] of [
    ["22023", 400],
    ["XX000", 500],
  ]) {
    const answer = await open("messages", {
      bluedeck_open_conversation: refused(code),
    })("POST", { body: captain });
    assert.equal(answer.status, status);
  }
});

test("the list of conversations grows in steps", async () => {
  const entries = Array.from({ length: 31 }, (_, index) => ({ id: index }));
  const ask = open("messages", {
    bluedeck_list_conversations: found(entries),
  });
  for (const [query, limit] of [
    ["", 31],
    ["?show=60", 61],
    ["?show=5", 31],
    ["?show=many", 31],
    ["?show=100000", 500],
  ]) {
    const answer = await ask("GET", { query });
    assert.deepEqual(answer.calls, [
      {
        name: "bluedeck_list_conversations",
        args: { p_user_id: member, p_limit: limit },
      },
    ]);
  }
  const first = await ask("GET");
  assert.equal(first.conversations.length, 30);
  assert.equal(first.more, true);
  const all = await ask("GET", { query: "?show=60" });
  assert.equal(all.conversations.length, 31);
  assert.equal(all.more, false);
});

test("a conversation is read in pages", async () => {
  const page = { ok: true, name: "Elif", messages: [], more: false };
  const ask = open(readsConversation, {
    bluedeck_read_conversation: found(page),
  });
  for (const [query, before] of [
    ["", null],
    ["?before=12", 12],
  ]) {
    const answer = await ask("GET", { query }, conversation);
    assert.equal(answer.name, "Elif");
    assert.deepEqual(answer.calls[0].args, {
      p_user_id: member,
      p_conversation_id: conversationId,
      p_before_id: before,
      p_limit: 50,
    });
  }
  for (const query of ["?before=", "?before=0", "?before=-1", "?before=1.5"]) {
    const answer = await ask("GET", { query }, conversation);
    assert.equal(answer.status, 400, query);
    assert.deepEqual(answer.calls, []);
  }
  const strange = await ask("GET", {}, { conversationId: "inbox" });
  assert.deepEqual([strange.status, strange.calls], [404, []]);
  const gone = await open(readsConversation, {
    bluedeck_read_conversation: found({ ok: false, reason: "not_found" }),
  })("GET", {}, conversation);
  assert.equal(gone.status, 404);
});

test("a message is checked before it is sent", async (t) => {
  quiet(t);
  const send = (body, answer = found({ ok: true, message: { id: 7 } })) =>
    open(readsConversation, { bluedeck_send_message: answer })(
      "POST",
      { body },
      conversation,
    );

  const sent = await send({ text: "  Good\0 morning\n", key });
  assert.deepEqual(sent.message, { id: 7 });
  assert.deepEqual(sent.calls[0].args, {
    p_user_id: member,
    p_conversation_id: conversationId,
    p_body: "Good morning",
    p_key: key,
  });
  assert.equal((await send({ text: "ş".repeat(2_000), key })).status, 200);

  for (const [body, code] of [
    [{ text: " \n ", key }, "invalid_message"],
    [{ text: "a".repeat(2_001), key }, "invalid_message"],
    [{ text: 5, key }, "invalid_message"],
    [{ text: "Hello", key: "1" }, "invalid_request"],
    [{ text: "Hello" }, "invalid_request"],
  ]) {
    const answer = await send(body);
    assert.deepEqual([answer.status, answer.code], [400, code]);
    assert.deepEqual(answer.calls, []);
  }

  const words = await send({ text: "Hello", key }, refused("BD010"));
  assert.deepEqual([words.status, words.code], [400, "refused_words"]);
  const quick = await send(
    { text: "Hello", key },
    found({ ok: false, reason: "too_many" }),
  );
  assert.equal(quick.status, 429);
  assert.match(quick.error, /very quickly/);
});

test("a member marks a conversation as read and deletes it", async (t) => {
  quiet(t);
  const ask = open(readsConversation, {
    bluedeck_clear_conversation: found(true),
  });
  const read = await ask("PATCH", { body: { readUpTo: 40 } }, conversation);
  assert.equal(read.status, 200);
  assert.deepEqual(read.calls[0].args, {
    p_user_id: member,
    p_conversation_id: conversationId,
    p_message_id: 40,
  });
  for (const readUpTo of [0, -3, 1.5, "40", null]) {
    const answer = await ask("PATCH", { body: { readUpTo } }, conversation);
    assert.deepEqual([answer.status, answer.calls], [400, []]);
  }

  assert.equal((await ask("DELETE", {}, conversation)).status, 200);
  const foreign = await open(readsConversation, {
    bluedeck_clear_conversation: found(false),
  })("DELETE", {}, conversation);
  assert.equal(foreign.status, 404);
});

test("a member sees the own blocks and takes them back", async (t) => {
  quiet(t);
  const blocks = [{ id: blockId, knownAs: { kind: "person", name: "Kaan" } }];
  const ask = open("blocks", {
    bluedeck_list_blocks: found(blocks),
    bluedeck_find_block: found(blockId),
  });
  assert.deepEqual((await ask("GET")).blocks, blocks);

  const one = await ask("GET", { query: "?kind=crew&id=3a77719f" });
  assert.equal(one.blockId, blockId);
  assert.deepEqual(one.calls, [
    {
      name: "bluedeck_find_block",
      args: {
        p_user_id: member,
        p_kind: "crew",
        p_subject_id: "3A77719F",
        p_member_id: null,
      },
    },
  ]);
  const none = await open("blocks")("GET", { query: "?kind=crew&id=3A77719F" });
  assert.equal(none.blockId, null);
  assert.equal((await ask("GET", { query: "?kind=crew" })).status, 400);

  const remove = open("blocks/[blockId]", {
    bluedeck_unblock_member: found(false),
  });
  // Somebody who taps twice gets what they wanted both times.
  const removed = await remove("DELETE", {}, { blockId });
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.calls[0].args, {
    p_user_id: member,
    p_block_id: blockId,
  });
  assert.equal((await remove("DELETE", {}, { blockId: "1" })).status, 404);
});

test("a report needs a reason and can block at the same time", async (t) => {
  const log = quiet(t);
  const report = (body, answers = {}) =>
    open("reports", {
      bluedeck_report_member: found({ ok: true }),
      bluedeck_block_member: found({ ok: true, blockId }),
      ...answers,
    })("POST", { body: { ...captain, ...body } });

  for (const reason of [undefined, "", "bored"]) {
    const answer = await report({ reason });
    assert.deepEqual([answer.status, answer.code], [400, "reason_required"]);
    assert.deepEqual(answer.calls, []);
  }
  for (const body of [
    { reason: "spam", note: 5 },
    { reason: "spam", block: "yes" },
  ]) {
    const answer = await report(body);
    assert.deepEqual([answer.status, answer.calls], [400, []]);
  }

  const plain = await report({
    reason: "fraud",
    note: ` ${"x".repeat(1_200)}`,
  });
  assert.equal(plain.blockId, null);
  assert.deepEqual(
    plain.calls.map(({ name }) => name),
    ["bluedeck_report_member"],
  );
  assert.equal(plain.calls[0].args.p_reason, "fraud");
  assert.equal(plain.calls[0].args.p_note, "x".repeat(1_000));

  // The report first: it copies what the block would close.
  const both = await report({ reason: "harassment", block: true });
  assert.equal(both.blockId, blockId);
  assert.deepEqual(
    both.calls.map(({ name }) => name),
    ["bluedeck_report_member", "bluedeck_block_member"],
  );

  const refusedReport = await report(
    { reason: "spam", block: true },
    { bluedeck_report_member: found({ ok: false, reason: "not_found" }) },
  );
  assert.equal(refusedReport.status, 404);
  assert.equal(refusedReport.calls.length, 1);

  const half = await report(
    { reason: "spam", block: true },
    { bluedeck_block_member: refused("40001") },
  );
  assert.deepEqual([half.status, half.code], [500, "not_blocked"]);
  assert.match(half.error, /report has arrived/);
  // The log says what failed, not for whom.
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [
      [
        "[members]",
        {
          event: "reported_but_not_blocked",
          code: "40001",
          message: "Private database details",
        },
      ],
    ],
  );
});

test("only an own block is named when somebody cannot join a team", async (t) => {
  quiet(t);
  for (const [answer, status, code] of [
    ["BD002", 409, "BLOCKED"],
    // The other person blocked this member, or cannot join for another reason.
    ["22023", 400, "INVITE_UNAVAILABLE"],
  ]) {
    const invited = await open("team-couple", {
      bluedeck_invite_team_couple: refused(answer),
    })("POST", { body: { crewId: "3A77719F" } });
    assert.deepEqual([invited.status, invited.code], [status, code]);
  }
});

test("only an administrator reads and decides reports", async (t) => {
  quiet(t);
  const denied = refused("42501");
  const names = {
    list: "bluedeck_list_reports_for_admin",
    decide: "bluedeck_decide_report",
    count: "bluedeck_count_open_reports",
    errors: "bluedeck_count_site_errors",
  };
  for (const [path, method, options, params] of [
    ["admin/reports", "GET"],
    [
      "admin/reports/[reportId]",
      "PATCH",
      { body: { decision: "no_problem" } },
      { reportId },
    ],
  ]) {
    const answer = await open(path, {
      [names.list]: denied,
      [names.decide]: denied,
    })(method, options, params);
    assert.deepEqual([answer.status, answer.code], [403, "administrator_only"]);
  }
  // The numbers say nothing about the person who asks, so the route checks.
  const numbers = { [names.count]: found(4), [names.errors]: found(2) };
  const curious = await open("admin/overview", numbers)("GET");
  assert.deepEqual([curious.status, curious.calls], [403, []]);
  const overview = await open("admin/overview", numbers, administrator)("GET");
  assert.deepEqual([overview.reports, overview.siteErrors], [4, 2]);

  const list = open("admin/reports", {
    [names.list]: found(Array.from({ length: 101 }, (_, id) => ({ id }))),
  });
  for (const [query, status] of [
    ["", "open"],
    ["?status=closed", "closed"],
    ["?status=all", "open"],
  ]) {
    const answer = await list("GET", { query });
    assert.deepEqual(answer.calls[0].args, {
      p_admin_user_id: member,
      p_status: status,
      p_limit: 101,
    });
    assert.equal(answer.reports.length, 100);
    assert.equal(answer.more, true);
  }
});

test("a decision about a report is one of four", async (t) => {
  quiet(t);
  const decide = (body, answer = found({ ok: true }), id = reportId) =>
    open("admin/reports/[reportId]", { bluedeck_decide_report: answer })(
      "PATCH",
      { body },
      { reportId: id },
    );
  for (const decision of [
    "no_problem",
    "content_removed",
    "account_suspended",
    "lift",
  ]) {
    const answer = await decide({ decision, note: `  ${"n".repeat(600)}` });
    assert.equal(answer.status, 200);
    // A job post may be gone from the home page, or be back on it.
    assert.deepEqual(answer.renewed, ["/[lang]"]);
    assert.deepEqual(answer.calls[0].args, {
      p_admin_user_id: member,
      p_report_id: reportId,
      p_decision: decision,
      p_note: "n".repeat(500),
    });
  }
  for (const body of [
    {},
    { decision: "delete" },
    { decision: "lift", note: 1 },
  ]) {
    const answer = await decide(body);
    assert.deepEqual([answer.status, answer.calls], [400, []]);
  }
  for (const [reason, status, code] of [
    ["not_found", 404, "not_found"],
    ["administrator", 409, "administrator"],
    ["already_decided", 409, "already_decided"],
    ["not_possible", 409, "already_decided"],
  ]) {
    const answer = await decide(
      { decision: "no_problem" },
      found({ ok: false, reason }),
    );
    assert.deepEqual([answer.status, answer.code], [status, code]);
    assert.deepEqual(answer.renewed, []);
  }
  const strange = await decide({ decision: "lift" }, undefined, "first");
  assert.deepEqual([strange.status, strange.calls], [404, []]);
});
