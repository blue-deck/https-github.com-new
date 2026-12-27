import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

test("authentication has no CAPTCHA in the forms, the routes or the Auth configuration", async () => {
  // These must change together: Auth rejects every request without a token when
  // its CAPTCHA is on, so a mismatch locks all users out.
  const config = await source("supabase/config.toml");
  assert.match(config, /\[auth\.captcha\]\s*enabled\s*=\s*false/);

  for (const path of [
    "app/login/page.tsx",
    "app/forgot-password/page.tsx",
    "app/api/auth/login/route.ts",
    "app/api/auth/signup/route.ts",
    "app/api/auth/forgot-password/route.ts",
    "app/api/auth/resend-confirmation/route.ts",
  ]) {
    assert.doesNotMatch(await source(path), /captcha|TurnstileWidget|isTurnstileConfigured/i, path);
  }
});

test("authentication routes keep per-address and per-email rate limits", async () => {
  for (const [path, prefix] of [
    ["app/api/auth/login/route.ts", "login"],
    ["app/api/auth/signup/route.ts", "signup"],
    ["app/api/auth/forgot-password/route.ts", "forgot-password"],
    ["app/api/auth/resend-confirmation/route.ts", "resend-confirmation"],
  ]) {
    const route = await source(path);
    assert.ok(route.includes("`" + prefix + ":ip:${clientIp}`"), path);
    assert.ok(route.includes("`" + prefix + ":email:${email}`"), path);
  }
});

test("the contact form keeps its own CAPTCHA verification", async () => {
  assert.match(await source("app/api/contact/route.ts"), /await verifyContactCaptcha\(/);
});

test("changing a password verifies the current one without a second sign-in", async () => {
  const settings = await source("app/settings/page.tsx");
  assert.doesNotMatch(settings, /auth\.signInWithPassword/);
  assert.match(settings, /current_password:\s*currentPassword/);
});
