import assert from "node:assert/strict";
import test from "node:test";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const settle = () => new Promise((resolve) => setImmediate(resolve));
const state = "s".repeat(43);
const tokenHash = "a1".repeat(28);
const accessToken = "t".repeat(200);

/** The browser's side; `looked` counts the looks at the session it has. */
function recovery(look = async () => ({})) {
  const did = { looked: 0 };
  const auth = {
    getUser() {
      did.looked += 1;
      return look();
    },
  };
  const steps = loadModule("app/[lang]/reset-password/recovery.ts", {
    "app/lib/supabase.ts": { supabase: { auth } },
  });
  return Object.assign(did, steps);
}

/**
 * The server; `answer` is a status, what goes wrong on the way there, or all
 * of the answer.
 */
function server(t, answer) {
  const { fetch } = globalThis;
  t.after(() => {
    globalThis.fetch = fetch;
  });
  const asked = [];
  globalThis.fetch = async (address, { method = "GET", body } = {}) => {
    asked.push([method, address, body && JSON.parse(body)]);
    if (answer instanceof Error) throw answer;
    return answer instanceof Response
      ? answer
      : new Response("{}", { status: answer });
  };
  return asked;
}

const confirm = "/api/auth/recovery/confirm";
const reset = "/api/auth/reset-password";
const proved = {
  search: `?state=${state}`,
  hash: `#access_token=${accessToken}&type=recovery&expires_in=3600`,
};
const unused = {
  search: `?state=${state}&type=recovery&token_hash=${tokenHash}`,
  hash: "",
};
const plain = { search: "", hash: "" };

test("a link that has proved itself on the way opens the form", async (t) => {
  const { openRecovery } = recovery();
  const asked = server(t, 200);
  assert.equal(await openRecovery(proved), "ready");
  assert.deepEqual(asked, [
    ["POST", confirm, { state, type: "recovery", accessToken }],
  ]);
});

test("a link that is still unused waits for a person", async (t) => {
  const { confirmRecovery, openRecovery } = recovery();
  const asked = server(t, 200);
  assert.equal(await openRecovery(unused), "ask");
  assert.deepEqual(asked, [], "a mail program that looks in uses nothing up");

  assert.equal(await confirmRecovery(unused), "ready");
  assert.deepEqual(asked, [
    ["POST", confirm, { state, type: "recovery", tokenHash }],
  ]);
});

test("the proof in a mail is as long as the sign-in service makes it", () => {
  const { isMailedToken } = loadModule("app/lib/mailedToken.ts");
  for (const [length, good] of [
    [55, false],
    [56, true],
    [57, false],
    [63, false],
    [64, true],
    [65, false],
  ]) {
    assert.equal(isMailedToken("a".repeat(length)), good, String(length));
  }
  assert.equal(isMailedToken("g".repeat(56)), false);
  assert.equal(isMailedToken(`${"a".repeat(56)}\n`), false);
});

test("without a link only what was proved before counts", async (t) => {
  const { openRecovery } = recovery();
  const asked = server(t, 200);
  assert.equal(await openRecovery(plain), "ready");
  assert.deepEqual(asked, [["GET", reset, undefined]]);
  server(t, 403);
  assert.equal(await openRecovery(plain), "expired");
});

test("a link that says itself that it is over is not sent", async (t) => {
  const { openRecovery } = recovery();
  const asked = server(t, 200);
  for (const link of [
    { search: "?error=access_denied", hash: "" },
    { search: `?state=${state}`, hash: "#error=x&error_code=otp_expired" },
  ]) {
    assert.equal(await openRecovery(link), "expired");
  }
  assert.deepEqual(asked, []);
});

test("half a proof or two of them are none", async (t) => {
  const { openRecovery } = recovery();
  const asked = server(t, 403);
  for (const link of [
    { ...proved, search: "" },
    { ...proved, search: "?state=short" },
    { ...proved, search: `?state=${state}&state=${state}` },
    { ...proved, hash: "#access_token=short&type=recovery" },
    { ...proved, hash: `#access_token=${accessToken}&type=signup` },
    { search: unused.search, hash: proved.hash },
    { ...unused, search: `?state=${state}&type=recovery&token_hash=xyz` },
  ]) {
    assert.equal(await openRecovery(link), "expired");
  }
  assert.ok(asked.every(([method]) => method === "GET"));
});

test("a server that is away is not a link that is over", async (t) => {
  const { confirmRecovery, openRecovery } = recovery();
  for (const trouble of [503, 429, new TypeError("Failed to fetch")]) {
    server(t, trouble);
    assert.equal(await openRecovery(proved), "unreachable");
    assert.equal(await confirmRecovery(unused), "unreachable");
  }
  server(t, 403);
  assert.equal(await openRecovery(proved), "expired");
});

test("saving says what became of the password", async (t) => {
  const { savePassword } = recovery();
  const asked = server(t, 200);
  assert.deepEqual(await savePassword("New-Pass-1"), saved("saved"));
  assert.deepEqual(asked, [["POST", reset, { password: "New-Pass-1" }]]);
  const often = { status: 429, headers: { "retry-after": "1200" } };
  for (const [answer, outcome] of [
    [400, saved("weak")],
    [403, saved("expired")],
    [429, saved("wait")],
    [Response.json({ code: "rate_limited" }, often), saved("wait", 1_200)],
    [503, saved("unsure")],
    [new Response("<html>", { status: 502 }), saved("unsure")],
    [
      Response.json({ code: "not_begun" }, { status: 503 }),
      saved("unreachable"),
    ],
    [new TypeError("Failed to fetch"), saved("unreachable")],
  ]) {
    server(t, answer);
    assert.deepEqual(await savePassword("New-Pass-1"), outcome);
  }
});

test("a session in this browser ends together with the old password", async (t) => {
  const page = recovery(() => Promise.reject(new Error("no connection")));
  server(t, 403);
  await page.savePassword("New-Pass-1");
  assert.equal(page.looked, 0);
  server(t, 200);
  assert.deepEqual(await page.savePassword("New-Pass-1"), saved("saved"));
  assert.equal(page.looked, 1, "it is asked for and so found to have ended");
});

/** What `savePassword` says. */
function saved(outcome, wait = 0) {
  return { outcome, wait };
}

function partsOf(node) {
  if (Array.isArray(node)) return node.flatMap(partsOf);
  if (!node?.props) return [];
  const { children, action } = node.props;
  return [
    node,
    ...[typeof children === "function" ? children({}) : children, action]
      .map(partsOf)
      .flat(),
  ];
}

/** The page itself; the answers of `recovery.ts` are given. */
function page(t, answers) {
  const asked = [];
  const addresses = [];
  globalThis.window = {
    location: {
      search: "?state=1",
      hash: "#token",
      pathname: "/reset-password",
    },
    history: {
      replaceState: (_state, _title, to) => addresses.push(to),
    },
  };
  t.after(() => {
    delete globalThis.window;
  });
  const { react, show } = stage();
  const say = (name) => async (given) => {
    asked.push([name, given]);
    return answers[name].shift();
  };
  const { ResetPassword } = loadModule("app/[lang]/reset-password/ResetPassword.tsx", {
    react,
    "next/link": { __esModule: true, default: "a" },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/components/signin/SignInPage.tsx": {
      SignInPage: ({ children }) => children,
    },
    "app/[lang]/reset-password/recovery.ts": {
      openRecovery: say("open"),
      confirmRecovery: say("confirm"),
      savePassword: say("save"),
    },
  });
  const part = show(() => ResetPassword());
  const find = (name) =>
    partsOf(part.now).filter(
      ({ type }) => type === name || type?.name === name,
    );
  return {
    asked,
    addresses,
    find,
    get title() {
      return find("EmptyState")[0]?.props.title;
    },
    get ways() {
      return find("ButtonLink").map(({ props }) => props.href);
    },
    async press() {
      find("Button")[0].props.onClick();
      await settle();
    },
    async save(password) {
      find("PasswordInput")[0].props.onChange(password);
      find("form")[0].props.onSubmit({ preventDefault() {} });
      await settle();
    },
  };
}

test("the proof does not stay in the address of the page", async (t) => {
  const opened = page(t, { open: ["ready"] });
  assert.equal(opened.title, "One moment…");
  await settle();
  assert.deepEqual(opened.addresses, ["/reset-password"]);
  assert.deepEqual(opened.asked, [
    ["open", { search: "?state=1", hash: "#token" }],
  ]);
  assert.equal(opened.find("form").length, 1);
});

test("a person goes on with an unused link, also after a lost connection", async (t) => {
  const opened = page(t, {
    open: ["ask", "ask"],
    confirm: ["unreachable", "ready"],
  });
  await settle();
  assert.equal(opened.title, "Set a new password");
  await opened.press();
  assert.equal(opened.title, "BlueDeck cannot be reached");
  await opened.press();
  await opened.press();
  assert.equal(opened.find("form").length, 1);
  assert.ok(
    opened.asked.every(([, given]) => given.hash === "#token"),
    "the link is not lost with the address",
  );
});

test("a link that is over leads to a new one", async (t) => {
  const opened = page(t, { open: ["expired"] });
  await settle();
  assert.equal(opened.title, "This link no longer works");
  assert.deepEqual(opened.ways, ["/forgot-password"]);
});

test("a new password is saved once it is strong enough", async (t) => {
  const opened = page(t, {
    open: ["ready"],
    save: [
      saved("weak"),
      saved("unreachable"),
      saved("wait", 1_200),
      saved("saved"),
    ],
  });
  await settle();
  await opened.save("short");
  assert.deepEqual(opened.asked.length, 1, "nothing is sent yet");
  assert.match(opened.find("FormError")[0].props.message, /every point/);
  await opened.save("Strong-Pass-1");
  assert.match(opened.find("FormError")[0].props.message, /every point/);
  await opened.save("Strong-Pass-1");
  assert.match(opened.find("FormError")[0].props.message, /cannot be reached/);
  await opened.save("Strong-Pass-1");
  assert.match(opened.find("FormError")[0].props.message, /in 20 minutes/);
  await opened.save("Strong-Pass-1");
  assert.equal(opened.title, "Your password was changed");
  assert.deepEqual(opened.ways, ["/login"]);
});

test("nobody is told that a password was changed when it is not sure", async (t) => {
  const opened = page(t, { open: ["ready"], save: [saved("unsure")] });
  await settle();
  await opened.save("Strong-Pass-1");
  assert.equal(opened.title, "Something went wrong");
  assert.deepEqual(opened.ways, ["/forgot-password", "/login"]);
});
