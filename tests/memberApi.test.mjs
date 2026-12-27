import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

/** The browser side of a member: a session, an address bar and the server. */
function browser(
  t,
  { session = { access_token: "token" }, sessionProblem = null, answer } = {},
) {
  const requests = [];
  const visited = [];
  const previous = { window: globalThis.window, fetch: globalThis.fetch };
  globalThis.window = {
    location: {
      pathname: "/yachts/1/crew",
      search: "?tab=waiting",
      replace: (address) => visited.push(address),
    },
  };
  globalThis.fetch = async (path, options) => {
    requests.push({ path, options });
    if (answer instanceof Error) throw answer;
    return answer;
  };
  t.after(() => Object.assign(globalThis, previous));
  const api = loadModule("app/lib/memberApi.ts", {
    "app/lib/supabase.ts": {
      supabase: {
        auth: {
          getSession: async () => ({
            data: { session },
            error: sessionProblem,
          }),
        },
      },
    },
  });
  return { ...api, requests, visited };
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
    sessionProblem: Object.assign(new Error("Failed to fetch"), {
      name: "AuthRetryableFetchError",
      status: 0,
    }),
  });
  const error = await lost.memberApi("/api/yachts").catch((problem) => problem);
  assert.equal(error.code, "offline");
  assert.deepEqual(lost.visited, [], "nobody is sent to the login page");

  const expired = browser(t, {
    session: null,
    sessionProblem: Object.assign(new Error("Invalid Refresh Token"), {
      name: "AuthApiError",
      status: 400,
      code: "refresh_token_not_found",
    }),
  });
  await assert.rejects(expired.memberApi("/api/yachts"));
  assert.equal(expired.visited.length, 1);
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
