import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const { NextRequest } = createRequire(import.meta.url)("next/server");
const { resolveSupabaseUrl } = loadModule("app/lib/supabaseConfig.ts");

const userId = "50000000-0000-4000-8000-000000000005";
const sessionId = "70000000-0000-4000-8000-0000000000aa";
const mailed = "a".repeat(56);
const site = "https://www.bluedeck.app";
const settings = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  AUTH_RECOVERY_STATE_SECRET: "only the server knows this sentence, not me",
};
const down = { name: "AuthRetryableFetchError", status: 0, message: "" };
const unreachable = { data: null, error: { code: "", message: "offline" } };

/**
 * The sign-in service and the database around the way to a new password, with
 * a browser that keeps the cookie. `fail` names what does not answer.
 */
function world(t) {
  const before = Object.keys(settings).map((key) => [key, process.env[key]]);
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [key, value] of before) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(console, "error", () => {});

  const account = { email: "mert@example.com", password: "before" };
  const accessToken = "x".repeat(120);
  const mails = [];
  const noted = [];
  const ended = [];
  const cookies = {};
  const fail = new Set();
  const openedAt = Math.floor(Date.now() / 1_000);
  let link = null;
  let mailUsed = false;

  const database = {
    issue(of) {
      link = { state: of.p_state_digest, email: of.p_email_digest };
      return true;
    },
    activate: (of) =>
      link?.state === of.p_state_digest && link.email === of.p_email_digest,
    bind(of) {
      if (link?.state !== of.p_state_digest || link.ticket) return false;
      link.ticket = of.p_ticket_digest;
      link.sealed = of.p_recovery_token_ciphertext;
      return true;
    },
    is_bound: (of) =>
      Boolean(link?.ticket) &&
      link.ticket === of.p_ticket_digest &&
      !link.claimed,
    claim(of) {
      if (link?.ticket !== of.p_ticket_digest || link.claimed) return null;
      link.claimed = of.p_processing_nonce;
      return { userId, tokenCiphertext: link.sealed };
    },
    finish: (of) => link.claimed === of.p_processing_nonce,
  };
  const short = {
    bluedeck_issue_password_recovery_transaction: "issue",
    bluedeck_activate_password_recovery_transaction: "activate",
    bluedeck_bind_password_recovery_transaction: "bind",
    bluedeck_password_recovery_ticket_is_bound: "is_bound",
    bluedeck_claim_password_recovery_transaction: "claim",
    bluedeck_finish_password_recovery_transaction: "finish",
  };
  const client = {
    async rpc(name, values) {
      if (fail.has(short[name])) return unreachable;
      return { data: database[short[name]](values), error: null };
    },
    auth: {
      async resetPasswordForEmail(email, { redirectTo }) {
        // Nobody learns that there is no such account.
        if (email === account.email) mails.push(redirectTo);
        return { data: {}, error: null };
      },
      async verifyOtp({ token_hash }) {
        if (fail.has("verify")) return { data: {}, error: down };
        if (token_hash !== mailed || mailUsed) {
          return {
            data: { user: null, session: null },
            error: { name: "AuthApiError", status: 403, code: "otp_expired" },
          };
        }
        mailUsed = true;
        return {
          data: {
            user: { id: userId },
            session: { access_token: accessToken },
          },
          error: null,
        };
      },
      async getClaims() {
        if (fail.has("claims")) return { data: null, error: down };
        return {
          data: {
            claims: {
              iss: `${resolveSupabaseUrl(settings.NEXT_PUBLIC_SUPABASE_URL)}/auth/v1`,
              aud: "authenticated",
              role: "authenticated",
              sub: userId,
              session_id: sessionId,
              email: account.email,
              iat: openedAt,
              exp: openedAt + 3_600,
              amr: [{ method: "recovery", timestamp: openedAt }],
            },
          },
          error: null,
        };
      },
      admin: {
        async updateUserById(id, { password }) {
          if (fail.has("save")) return { data: {}, error: down };
          account.password = password;
          return { data: { user: { id } }, error: null };
        },
        async signOut(token, scope) {
          ended.push(scope);
          if (fail.has("end")) return { error: down };
          // The new password has ended this session together with the others.
          return account.password === "before"
            ? { error: null }
            : { error: { name: "AuthSessionMissingError", status: 400 } };
        },
      },
    },
  };

  const said = {};
  const ask = async (path, method, body) => {
    const route = loadModule(`app/api/auth/${path}/route.ts`, {
      "@supabase/supabase-js": { createClient: () => client },
      "app/lib/requestRateLimitServer.ts": {
        consumeRequestRateLimit: () => ({
          allowed: !fail.has("often"),
          retryAfterSeconds: 900,
        }),
      },
      "app/lib/turnstileServer.ts": {
        isTurnstileConfigured: () => false,
        getClientIp: () => "",
      },
      "app/lib/siteErrorStore.ts": {
        saveSiteError: async (side, { place, message }) =>
          noted.push(`${place}: ${message}`),
      },
    });
    const response = await route[method](
      new NextRequest(`${site}/api/auth/${path}`, {
        method,
        headers: {
          origin: site,
          "sec-fetch-site": "same-origin",
          ...(body ? { "content-type": "application/json" } : {}),
          cookie: Object.entries(cookies)
            .map(([name, value]) => `${name}=${value}`)
            .join("; "),
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    );
    for (const { name, value, maxAge, httpOnly } of response.cookies.getAll()) {
      assert.equal(httpOnly, true);
      if (maxAge === 0) delete cookies[name];
      else cookies[name] = value;
    }
    said.code = (await response.json()).code;
    said.wait = response.headers.get("retry-after");
    return response.status;
  };

  return {
    account,
    cookies,
    ended,
    fail,
    mails,
    noted,
    /** The code and the waiting time in the last answer. */
    said,
    /** Asks for the mail and returns what its link says. */
    async request(email = account.email) {
      const status = await ask("forgot-password", "POST", {
        email,
        captchaToken: "",
        website: "",
      });
      const address = mails.at(-1);
      return {
        status,
        state: address && new URL(address).searchParams.get("state"),
      };
    },
    confirm: (state, tokenHash = mailed) =>
      ask("recovery/confirm", "POST", { state, type: "recovery", tokenHash }),
    ready: () => ask("reset-password", "GET"),
    save: (password) => ask("reset-password", "POST", { password }),
  };
}

const fresh = "A-new-Passw0rd";

test("a mailed link leads to a new password, once", async (t) => {
  const { request, confirm, ready, save, ...now } = world(t);
  const { status, state } = await request();
  assert.equal(status, 200);
  assert.equal(await ready(), 403, "the link has not been opened yet");
  assert.equal(await confirm(state), 200);
  assert.equal(await ready(), 200);

  assert.equal(await save("weak"), 400);
  assert.equal(now.account.password, "before");
  assert.equal(await save(fresh), 200);
  assert.equal(now.account.password, fresh);
  // Whoever knew the old password is signed out everywhere.
  assert.deepEqual(now.ended, ["global"]);
  assert.deepEqual(now.cookies, {});

  assert.equal(await save("Another-Passw0rd"), 403);
  assert.equal(await confirm(state), 403);
  assert.equal(now.account.password, fresh);
  assert.deepEqual(now.noted, []);
});

test("a session that may still be open is noted", async (t) => {
  const { request, confirm, save, ...now } = world(t);
  const { state } = await request();
  await confirm(state);
  now.fail.add("end");
  // The password is the new one all the same.
  assert.equal(await save(fresh), 200);
  assert.equal(now.account.password, fresh);
  assert.equal(now.noted.length, 1);
  assert.match(now.noted[0], /^password-recovery: sessions_not_ended/);
});

test("without the mail nobody gets there", async (t) => {
  const { request, confirm, save, ...now } = world(t);
  const unknown = await request("nobody@example.com");
  assert.deepEqual([unknown.status, now.mails.length], [200, 0]);

  const { state } = await request();
  assert.equal(await confirm(state, "b".repeat(56)), 403);
  assert.equal(await confirm("s".repeat(43)), 403);
  assert.equal(await save(fresh), 403);
  assert.equal(now.account.password, "before");
  // None of this is a fault of the site.
  assert.deepEqual(now.noted, []);
});

test("an outage does not use up the link", async (t) => {
  const { request, confirm, ready, save, ...now } = world(t);
  const { state } = await request();

  now.fail.add("verify");
  assert.equal(await confirm(state), 503);
  now.fail.clear();
  assert.equal(await confirm(state), 200);

  now.fail.add("save");
  assert.equal(await ready(), 200);
  assert.equal(await save(fresh), 503);
  assert.equal(now.account.password, "before");
  assert.deepEqual(now.noted, [
    "password-recovery: link_not_checked",
    "password-recovery: password_not_saved",
  ]);
});

test("trouble before anything has begun leaves the link and the password alone", async (t) => {
  const { request, confirm, ready, save, ...now } = world(t);
  const { state } = await request();
  assert.equal(await confirm(state), 200);

  now.fail.add("is_bound");
  assert.equal(await ready(), 503);
  now.fail.clear();
  assert.equal(await ready(), 200);

  now.fail.add("claim");
  assert.equal(await save(fresh), 503);
  assert.equal(now.said.code, "not_begun");
  assert.equal(now.account.password, "before");
  now.fail.clear();
  assert.equal(await save(fresh), 200);
  assert.equal(now.account.password, fresh);
  assert.deepEqual(now.noted, [
    "password-recovery: link_not_checked",
    "password-recovery: not_claimed",
  ]);
});

test("too many attempts cost time, not the link", async (t) => {
  const { request, confirm, ready, save, ...now } = world(t);
  const { state } = await request();
  const refused = async (ask) => {
    now.fail.add("often");
    assert.equal(await ask(), 429);
    assert.equal(now.said.wait, "900");
    now.fail.clear();
  };
  await refused(async () => (await request()).status);
  await refused(() => confirm(state));
  assert.equal(await confirm(state), 200);
  await refused(ready);
  assert.equal(await ready(), 200);
  await refused(() => save(fresh));
  assert.equal(await save(fresh), 200);
  assert.deepEqual(now.noted, []);
});

test("a proof that cannot be looked at right now is not called wrong", async (t) => {
  const { request, confirm, ...now } = world(t);
  const { state } = await request();
  now.fail.add("claims");
  assert.equal(await confirm(state), 503);
  assert.deepEqual(now.ended, []);
  assert.deepEqual(now.noted, ["password-recovery: link_not_checked"]);
});

test("a database that does not answer is written down", async (t) => {
  const { request, confirm, save, ...now } = world(t);
  now.fail.add("issue");
  assert.deepEqual(await request(), { status: 503, state: undefined });
  now.fail.clear();
  const { state } = await request();
  now.fail.add("bind");
  now.fail.add("is_bound");
  assert.equal(await confirm(state), 503);
  assert.equal(await save(fresh), 403);
  assert.deepEqual(now.noted, [
    "password-recovery: not_begun",
    "password-recovery: link_not_bound",
  ]);
});

test("the way works without a secret of its own", async (t) => {
  for (const [secret, databaseSecret, saved] of [
    ["", "service", 200],
    ["too short", "service", 200],
    // What was sealed with one key stays closed for another.
    ["", "another", 403],
  ]) {
    const { account, request, confirm, save, noted } = world(t);
    process.env.AUTH_RECOVERY_STATE_SECRET = secret;
    const { state } = await request();
    assert.equal(await confirm(state), 200);
    process.env.SUPABASE_SERVICE_ROLE_KEY = databaseSecret;
    assert.equal(await save(fresh), saved, databaseSecret);
    assert.equal(account.password, saved === 200 ? fresh : "before");
    assert.deepEqual(noted, []);
  }
});

test("a site without any key says that it cannot help", async (t) => {
  const { request, mails, noted } = world(t);
  delete process.env.AUTH_RECOVERY_STATE_SECRET;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  // Without any key there is nobody to tell.
  assert.equal((await request()).status, 503);
  assert.deepEqual([mails, noted], [[], []]);
});
