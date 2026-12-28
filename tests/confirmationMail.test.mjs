import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const { NextRequest } = createRequire(import.meta.url)("next/server");
const site = "https://www.bluedeck.app";
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Asks for a new link; `problem` is what the sign-in service answers. */
async function sendAgain(t, problem = null) {
  const settings = {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  };
  const before = Object.keys(settings).map((key) => [key, process.env[key]]);
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [key, value] of before) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(console, "error", () => {});
  const asked = [];
  const noted = [];
  const { POST } = loadModule("app/api/auth/resend-confirmation/route.ts", {
    "@supabase/supabase-js": {
      createClient: () => ({
        auth: {
          resend: async (mail) => (asked.push(mail), { error: problem }),
        },
      }),
    },
    "app/lib/turnstileServer.ts": {
      isTurnstileConfigured: () => false,
      getClientIp: () => "",
    },
    "app/lib/siteErrorStore.ts": {
      saveSiteError: async (_side, { message }) => noted.push(message),
    },
  });
  const response = await POST(
    new NextRequest(`${site}/api/auth/resend-confirmation`, {
      method: "POST",
      headers: {
        origin: site,
        "sec-fetch-site": "same-origin",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "Mert@Example.com",
        next: "/jobs",
        captchaToken: "",
      }),
    }),
  );
  const { code = "" } = await response.json();
  return { asked, noted, said: [response.status, code] };
}

test("the link of a new account is sent again", async (t) => {
  const { asked, said } = await sendAgain(t);
  assert.deepEqual(said, [200, ""]);
  assert.equal(asked[0].type, "signup");
  assert.equal(asked[0].email, "mert@example.com");
  assert.equal(
    new URL(asked[0].options.emailRedirectTo).searchParams.get("next"),
    "/jobs",
  );
});

test("asking twice does not tell that there is an account", async (t) => {
  // Only an address that waits for its confirmation ever gets this answer.
  const tooSoon = {
    code: "over_email_send_rate_limit",
    status: 429,
    message:
      "For security purposes, you can only request this after 51 seconds.",
  };
  const { noted, said } = await sendAgain(t, tooSoon);
  assert.deepEqual(said, (await sendAgain(t)).said);
  assert.deepEqual(noted, []);
});

test("a link that is not sent is not promised", async (t) => {
  for (const [problem, said, noted] of [
    [
      {
        code: "over_email_send_rate_limit",
        status: 429,
        message: "email rate limit exceeded",
      },
      [429, "rate_limited"],
      [],
    ],
    [
      { code: "over_request_rate_limit", status: 429, message: "" },
      [429, "rate_limited"],
      [],
    ],
    [
      { code: "captcha_failed", status: 400, message: "" },
      [400, "captcha_failed"],
      [],
    ],
    [
      { code: "unexpected_failure", status: 500, message: "SMTP" },
      [503, "service_unavailable"],
      ["link_not_sent_again (unexpected_failure)"],
    ],
  ]) {
    const answer = await sendAgain(t, problem);
    assert.deepEqual(answer.said, said);
    assert.deepEqual(answer.noted, noted);
  }
});

test("every address gets its answer after the same time", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { evenAnswerTime } = loadModule("app/lib/evenAnswerTime.ts");
  let answer = "";
  // Without a mail the service answers at once.
  void evenAnswerTime(async () => "none").then((said) => (answer = said));
  await settle();
  t.mock.timers.tick(1_999);
  await settle();
  assert.equal(answer, "");
  t.mock.timers.tick(1);
  await settle();
  assert.equal(answer, "none");

  // A slow mail is not waited for any longer than it takes.
  let sent;
  const mail = new Promise((resolve) => (sent = resolve));
  void evenAnswerTime(() => mail).then((said) => (answer = said));
  t.mock.timers.tick(5_000);
  sent("sent");
  await settle();
  assert.equal(answer, "sent");
});
