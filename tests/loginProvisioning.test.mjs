import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const nativeRequire = createRequire(import.meta.url);
const compiled = new Map();
const origin = "https://www.bluedeck.app";

// Run the actual login and account-authentication modules against controlled
// Supabase responses. Origin, body, CAPTCHA and rate-limit guards remain real.
function harness(options = {}) {
  const events = [];
  const noted = [];
  const cache = new Map();
  const user = { id: "11111111-1111-4111-8111-111111111111" };
  const authClient = { auth: {
    async signInWithPassword(credentials) {
      events.push("password");
      assert.equal(credentials.options.captchaToken, "test-captcha");
      const error = options.outage ?? (options.invalid ? { code: options.invalid } : null);
      return { data: { user, session: error ? null : { access_token: "access", refresh_token: "refresh" } }, error };
    },
    async getUser() { events.push("user"); return { data: { user }, error: null }; },
    async getClaims() { events.push("claims"); return { data: { claims: {
      sub: user.id, session_id: "22222222-2222-4222-8222-222222222222", amr: [{ method: "password" }],
    } }, error: null }; },
  } };
  // Like the database: only the session of a finished account counts as live.
  let ready = options.ready !== false;
  const serviceClient = { async rpc(name) {
    events.push(name);
    if (name === "bluedeck_account_is_suspended") return { data: options.suspended ?? null, error: null };
    if (name === "bluedeck_account_is_ready") return { data: ready, error: null };
    if (name === "bluedeck_recover_signup_account") {
      if (options.recoveryError) return { data: null, error: { code: "PGRST002" } };
      ready = options.recover !== false;
      return { data: ready, error: null };
    }
    assert.equal(name, "bluedeck_bearer_session_is_live");
    return { data: ready && options.live !== false, error: null };
  } };
  const env = {
    NODE_ENV: "production", VERCEL: "1", NEXT_PUBLIC_SITE_URL: origin,
    NEXT_PUBLIC_SUPABASE_URL: "https://onftggrmmpvvwgxxzywo.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service",
    TURNSTILE_SITE_KEY: "0xAAAAAAAAAAAAAAAAAAAAAA", TURNSTILE_SECRET_KEY: "0xBBBBBBBBBBBBBBBBBBBBBB",
  };
  function load(file) {
    if (cache.has(file.href)) return cache.get(file.href).exports;
    const loaded = { exports: {} };
    cache.set(file.href, loaded);
    if (!compiled.has(file.href)) compiled.set(file.href, ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText);
    const requireLocal = (specifier) => {
      if (specifier === "server-only") return {};
      if (specifier.endsWith("/siteErrorStore")) return {
        saveSiteError: async (_side, { place, message }) => { noted.push(`${place}: ${message}`); },
      };
      if (specifier === "next/server") return { NextResponse: { json: Response.json } };
      if (specifier === "@supabase/supabase-js") return { createClient(_url, key) {
        return key === "service" ? serviceClient : authClient;
      } };
      if (specifier.startsWith(".")) return load(new URL(`${specifier}.ts`, file));
      return nativeRequire(specifier);
    };
    new Function("require", "module", "exports", "process", "console", compiled.get(file.href))(
      requireLocal, loaded, loaded.exports, { env }, { error() {} },
    );
    return loaded.exports;
  }
  return { ...load(new URL("../app/api/auth/login/route.ts", import.meta.url)), events, noted };
}

function loginRequest() {
  return new Request(`${origin}/api/auth/login`, {
    method: "POST", headers: { origin, "sec-fetch-site": "same-origin",
      "content-type": "application/json", "x-vercel-forwarded-for": "203.0.113.1" },
    body: JSON.stringify({ email: "crew@example.invalid", password: "test-password", captchaToken: "test-captcha" }),
  });
}

test("password login completes interrupted setup before returning browser tokens", async () => {
  const api = harness({ ready: false });
  const response = await api.POST(loginRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, accessToken: "access", refreshToken: "refresh" });
  assert.deepEqual(api.events, ["password", "user", "claims", "bluedeck_bearer_session_is_live",
    "bluedeck_account_is_ready", "bluedeck_recover_signup_account", "bluedeck_bearer_session_is_live"]);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
});

test("a finished account is asked about once", async () => {
  const api = harness();
  assert.equal((await api.POST(loginRequest())).status, 200);
  assert.deepEqual(api.events, ["password", "user", "claims", "bluedeck_bearer_session_is_live"]);
});

test("login never returns tokens for failed setup or revoked sessions", async () => {
  for (const [options, trace] of [
    [{ ready: false, recover: false }, "sign-in: account_not_ready"],
    [{ ready: false, recoveryError: true }, "sign-in: account_not_checked (PGRST002)"],
    [{ live: false }, "login: session_refused"],
  ]) {
    const api = harness(options);
    const response = await api.POST(loginRequest());
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { ok: false, error: "Login failed.", code: "service_unavailable" });
    // The password was right: somebody has to be able to find out why.
    assert.deepEqual(api.noted, [trace]);
  }
});

test("invalid credentials never reach privileged account provisioning", async () => {
  const api = harness({ invalid: "invalid_credentials" });
  const response = await api.POST(loginRequest());
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "invalid_credentials");
  assert.deepEqual(api.events, ["password"]);
});

test("nobody looks for a mistake in a password that was not read", async () => {
  for (const outage of [
    { name: "AuthRetryableFetchError", status: 0 },
    { name: "AuthApiError", status: 500, code: "unexpected_failure" },
  ]) {
    const response = await harness({ outage }).POST(loginRequest());
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "service_unavailable");
  }
  const busy = { name: "AuthApiError", status: 429, code: "over_request_rate_limit" };
  const response = await harness({ outage: busy }).POST(loginRequest());
  assert.equal(response.status, 429);
  assert.equal((await response.json()).code, "rate_limited");
});

test("only whoever knows the password learns of a suspension", async () => {
  for (const [suspended, code] of [
    [true, "account_suspended"],
    [false, "invalid_credentials"],
    [undefined, "invalid_credentials"],
  ]) {
    const api = harness({ invalid: "user_banned", suspended });
    const response = await api.POST(loginRequest());
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, code);
    assert.deepEqual(api.events, ["password", "bluedeck_account_is_suspended"]);
  }
});
