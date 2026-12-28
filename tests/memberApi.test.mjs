import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const refused = Object.assign(new Error("Invalid Refresh Token"), {
  name: "AuthApiError",
  status: 400,
  code: "refresh_token_not_found",
});
const unreachable = Object.assign(new Error("Failed to fetch"), {
  name: "AuthRetryableFetchError",
  status: 0,
});

/** The browser side of a member: a session, an address bar and the server. */
function browser(
  t,
  {
    page = "/yachts/1/crew",
    session = { access_token: "token", user: { id: "mert" } },
    sessionProblem = null,
    renewed = { data: { session: null }, error: refused },
    answer,
  } = {},
) {
  const requests = [];
  const visited = [];
  const renewals = [];
  const previous = { window: globalThis.window, fetch: globalThis.fetch };
  globalThis.window = {
    location: {
      pathname: page,
      search: "?tab=waiting",
      hash: "",
      replace: (address) => visited.push(address),
    },
  };
  globalThis.fetch = async (path, options) => {
    requests.push({ path, options });
    const given = typeof answer === "function" ? answer(options) : answer;
    if (given instanceof Error) throw given;
    return given;
  };
  t.after(() => Object.assign(globalThis, previous));
  const noted = [];
  const api = loadModule("app/lib/memberApi.ts", {
    "app/lib/browserErrors.ts": {
      noteBrowserProblem: (message) => noted.push(message),
    },
    "app/lib/supabase.ts": {
      readPersistedSupabaseBrowserSession: () => ({
        expiresAt: 0,
        userId: session?.user.id ?? "",
      }),
      supabase: {
        auth: {
          getSession: async () => ({
            data: { session },
            error: sessionProblem,
          }),
          refreshSession: async () => {
            renewals.push(true);
            return renewed;
          },
          onAuthStateChange() {},
        },
      },
    },
  });
  return { ...api, requests, visited, renewals, noted };
}

test("a request carries the session of the member and never a cached answer", async (t) => {
  const { memberApi, requests } = browser(t, {
    answer: Response.json({ ok: true, yachts: [] }),
  });
  assert.deepEqual(await memberApi("/api/yachts"), { ok: true, yachts: [] });
  assert.equal(requests[0].options.headers.Authorization, "Bearer token");
  assert.equal(requests[0].options.cache, "no-store");
  assert.equal(requests[0].options.body, undefined);
});

test("a refusal keeps the server's text and code", async (t) => {
  const { memberApi, memberApiMessage } = browser(t, {
    answer: Response.json(
      { ok: false, error: "Yacht not found.", code: "not_found" },
      { status: 404 },
    ),
  });
  const error = await memberApi("/api/yachts/1", {
    method: "PATCH",
    body: { name: "Aurora" },
  }).catch((refusal) => refusal);
  assert.equal(error.status, 404);
  assert.equal(error.code, "not_found");
  assert.equal(memberApiMessage(error), "Yacht not found.");
});

test("an answer of the hosting instead of BlueDeck is written down", async (t) => {
  let answer;
  const { memberApi, noted } = browser(t, { answer: () => answer });
  const ask = (path, options) =>
    memberApi(path, options).catch(({ status }) => status);

  // BlueDeck answers in its own words, also when something of it broke.
  answer = Response.json({ ok: false, error: "No" }, { status: 500 });
  assert.equal(await ask("/api/yachts"), 500);
  assert.deepEqual(noted, []);

  answer = new Response("FUNCTION_INVOCATION_TIMEOUT", { status: 504 });
  const yacht = "/api/yachts/6f0c2a7e-1d1e-4a52-9d7f-0a5f3c1b2d4e/crew?x=1";
  assert.equal(await ask(yacht), 504);
  answer = new Response("<html>", { status: 502 });
  assert.equal(await ask("/api/blocks", { method: "POST", body: {} }), 502);
  assert.deepEqual(noted, [
    "GET /api/yachts/…/crew answered 504",
    "POST /api/blocks answered 502",
  ]);
});

test("without a connection the member reads what to do", async (t) => {
  const { memberApi, memberApiMessage, connectionProblem } = browser(t, {
    answer: new TypeError("Failed to fetch"),
  });
  const error = await memberApi("/api/yachts").catch((problem) => problem);
  assert.equal(error.code, "offline");
  assert.equal(memberApiMessage(error), connectionProblem);
  assert.equal(
    memberApiMessage(new Error("internal detail")),
    connectionProblem,
  );
});

test("an ended session leads to sign-in and back to the same page", async (t) => {
  const ended = browser(t, {
    answer: Response.json({ ok: false }, { status: 401 }),
  });
  await assert.rejects(ended.memberApi("/api/yachts"));
  assert.deepEqual(ended.visited, [
    `/login?next=${encodeURIComponent("/yachts/1/crew?tab=waiting")}`,
  ]);
});

test("a page that everybody can open stays when the session has ended", async (t) => {
  const refusal = () => Response.json({ ok: false }, { status: 401 });
  for (const page of ["/jobs", "/support", "/crews", "/find-crew/BDTEST01"]) {
    const visitor = browser(t, { page, answer: refusal });
    // What looks for news on every page takes nobody away from their form.
    const error = await visitor
      .memberApi("/api/notifications/unread")
      .catch((problem) => problem);
    assert.equal(error.code, "login_required");
    assert.deepEqual(visitor.visited, [], page);
    // Whoever wants to do something signs in first.
    await assert.rejects(
      visitor.memberApi("/api/saved-jobs", { method: "POST", body: {} }),
    );
    assert.equal(visitor.visited.length, 1, page);
  }
  for (const page of ["/crew", "/crew/BDTEST01", "/find-crew/saved"]) {
    const member = browser(t, { page, answer: refusal });
    await assert.rejects(member.memberApi("/api/crew/BDTEST01/cv"));
    assert.equal(member.visited.length, 1, page);
  }
});

test("a pass that ran out unnoticed is renewed once for everything", async (t) => {
  // The clock of this device is slow, so it still believes in the old pass.
  const member = browser(t, {
    renewed: { data: { session: { access_token: "new" } }, error: null },
    answer: ({ headers }) =>
      headers.Authorization === "Bearer new"
        ? Response.json({ ok: true })
        : Response.json({ ok: false }, { status: 401 }),
  });
  assert.deepEqual(
    await Promise.all([
      member.memberApi("/api/yachts"),
      member.memberApi("/api/messages", { method: "POST", body: { a: 1 } }),
    ]),
    [{ ok: true }, { ok: true }],
  );
  assert.equal(member.renewals.length, 1);
  assert.equal(member.requests.length, 4);
  assert.equal(member.requests[3].options.body, '{"a":1}');
  assert.deepEqual(member.visited, []);
});

test("nobody has to sign in again because the sign-in service is down", async (t) => {
  for (const problem of [
    unreachable,
    Object.assign(new Error("Bad gateway"), {
      name: "AuthUnknownError",
    }),
    Object.assign(new Error("Too many"), {
      name: "AuthApiError",
      status: 429,
    }),
  ]) {
    const member = browser(t, {
      renewed: { data: { session: null }, error: problem },
      answer: () => Response.json({ ok: false }, { status: 401 }),
    });
    const error = await member.memberApi("/api/yachts").catch((gone) => gone);
    assert.equal(error.code, "offline");
    assert.deepEqual(member.visited, []);
  }
});

test("an answer that never comes is given up after a while", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const member = browser(t, {
    answer: ({ signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason)),
      ),
  });
  const waitFor = async (request, seconds) => {
    let ended = null;
    const waiting = member
      .memberApi("/api/messages/1", request)
      .catch((problem) => {
        ended = problem;
      });
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(seconds * 1_000 - 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(ended, null, `gave up before ${seconds} seconds`);
    t.mock.timers.tick(1);
    await waiting;
    assert.equal(ended.code, "offline");
  };
  await waitFor({}, 30);
  await waitFor({ method: "POST", body: { text: "Hi" } }, 30);
  // A file on a slow connection, and what takes the server longer.
  await waitFor({ method: "POST", body: new FormData() }, 300);
  await waitFor({ method: "POST", seconds: 70 }, 70);
});

test("without a session only an invitation link asks the server", async (t) => {
  const visitor = browser(t, {
    session: null,
    answer: Response.json({ ok: true, invitation: {} }),
  });
  await visitor.memberApi("/api/crew-invitations/token");
  assert.equal(visitor.requests[0].options.headers.Authorization, undefined);
  await assert.rejects(
    visitor.memberApi("/api/crew-invitations/token", {
      method: "POST",
      body: { answer: "accept" },
    }),
  );
  await assert.rejects(visitor.memberApi("/api/yachts"));
  assert.equal(visitor.requests.length, 1);
  assert.equal(visitor.visited.length, 2);
});

test("a session that cannot be renewed without a connection has not ended", async (t) => {
  const lost = browser(t, {
    session: null,
    sessionProblem: unreachable,
  });
  const error = await lost.memberApi("/api/yachts").catch((problem) => problem);
  assert.equal(error.code, "offline");
  assert.deepEqual(lost.visited, [], "nobody is sent to the login page");

  for (const sessionProblem of [
    refused,
    { name: "AuthSessionMissingError", status: 400 },
    { name: "AuthApiError", status: 401 },
    { name: "AuthApiError", status: 400, code: "session_expired" },
  ]) {
    const expired = browser(t, { session: null, sessionProblem });
    await assert.rejects(expired.memberApi("/api/yachts"));
    assert.equal(expired.visited.length, 1, sessionProblem.name);
  }
});

test("an answer that was cut off is not taken for an empty one", async (t) => {
  for (const text of ["", '{"ok":true,"yachts":[', "null", "<html></html>"]) {
    const { memberApi } = browser(t, { answer: new Response(text) });
    const error = await memberApi("/api/yachts").catch((problem) => problem);
    assert.equal(error?.code, "offline", text);
  }
});

test("only a clear no means that nothing was changed", async (t) => {
  const { wasRefused, MemberApiError } = browser(t);
  assert.equal(wasRefused(new MemberApiError("No.", 409, "limit")), true);
  assert.equal(wasRefused(new MemberApiError("Failed.", 500, "")), false);
  assert.equal(wasRefused(new MemberApiError("Lost.", 0, "offline")), false);
  assert.equal(wasRefused(new Error("anything else")), false);
});
