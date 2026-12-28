import assert from "node:assert/strict";
import test from "node:test";
import { buttons, drawing, links, readable } from "./helpers/drawing.mjs";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Every element of a drawn page, also those inside a field or a note. */
function partsOf(node) {
  if (Array.isArray(node)) return node.flatMap(partsOf);
  if (!node?.props) return [];
  const { children, action, below } = node.props;
  return [
    node,
    ...[typeof children === "function" ? children({}) : children, action, below]
      .map(partsOf)
      .flat(),
  ];
}

/** The window of a browser that has opened `search`. */
function browser(t, search = "") {
  const visited = [];
  globalThis.window = {
    location: { search, replace: (to) => visited.push(["replace", to]) },
  };
  // What a browser reads out of a form.
  const { FormData } = globalThis;
  globalThis.FormData = class {
    constructor({ fields }) {
      this.fields = fields;
    }
    get(name) {
      return this.fields[name] ?? null;
    }
    has(name) {
      return name in this.fields;
    }
  };
  t.after(() => {
    delete globalThis.window;
    globalThis.FormData = FormData;
  });
  return visited;
}

/**
 * A sign-in page in use. `answer` is what the service says, `pass` what the
 * security check gives. `send(fields)` fills the form in and sends it.
 */
function open(
  t,
  [path, name, props = {}],
  { answer, pass = "pass", search, user = "", starts = true, own = false } = {},
) {
  const visited = browser(t, search);
  const made = {
    requests: [],
    sessions: [],
    focused: [],
    told: [],
    renewed: 0,
  };
  const { react, show } = stage();
  const mocks = {
    react,
    "next/link": { __esModule: true, default: "a" },
    "next/navigation": {
      useRouter: () => ({
        replace: (to) => visited.push(["router", to]),
      }),
    },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/components/useSecurityCheck.tsx": {
      useSecurityCheck: (siteKey, action) => {
        made.action = action;
        return {
          start() {},
          pass: async () => pass,
          renew: () => (made.renewed += 1),
          failure: "The check failed.",
          widget: null,
        };
      },
    },
    "app/lib/feedback.ts": {
      notify: { success: (text) => made.told.push(text) },
    },
    "app/lib/ownDevice.ts": { isOwnDevice: () => own },
    "app/lib/signedInUser.ts": { useSignedInUser: () => user },
    "app/lib/webBrowserSession.ts": {
      async startWebBrowserSession(session) {
        made.sessions.push(session);
        return starts;
      },
      storedSessionHasEnded: () => false,
    },
  };
  const signIn = loadModule("app/lib/signIn.ts", mocks);
  const shown = loadModule(path, {
    ...mocks,
    "app/lib/signIn.ts": {
      ...signIn,
      async askSignIn(service, body) {
        made.requests.push([service, body]);
        return answer;
      },
    },
  });
  const part = show(() => shown[name](props));
  const page = {
    made,
    visited,
    signIn,
    part,
    find: (type) =>
      partsOf(part.now).filter(
        (element) => element.type === type || element.type?.name === type,
      ),
    press(label) {
      const button = partsOf(part.now).find(
        ({ props: { onClick, children } }) => onClick && children === label,
      );
      button.props.onClick();
      return settle();
    },
    /** What the form says about its fields. */
    get errors() {
      return [...page.find("Field"), ...page.find("Checkbox")]
        .filter(({ props: { error } }) => error)
        .map(({ props: { label, name, error } }) => [label ?? name, error]);
    },
    get problem() {
      return page.find("FormError")[0].props.message;
    },
    async send(fields) {
      page.find("form")[0].props.onSubmit({
        preventDefault() {},
        currentTarget: {
          fields,
          querySelector: (selector) => ({
            focus: () => made.focused.push(selector.match(/"(.+)"/)[1]),
          }),
        },
      });
      await settle();
    },
  };
  return page;
}

const refused = (code) => ({ ok: false, code });
const login = ["app/login/LoginForm.tsx", "LoginForm", { siteKey: "key" }];
const signup = (role) => [
  "app/signup/[type]/SignupForm.tsx",
  "SignupForm",
  { role, siteKey: "key" },
];
const forgot = [
  "app/forgot-password/ForgotPassword.tsx",
  "ForgotPassword",
  { siteKey: "key" },
];
const tokens = {
  ok: true,
  answer: { accessToken: "access", refreshToken: "refresh" },
};
const right = { email: " Mert@Example.com ", password: "Right-1!" };

test("the services answer in one word why they refuse", async (t) => {
  const { askSignIn } = loadModule("app/lib/signIn.ts");
  const { fetch } = globalThis;
  t.after(() => {
    globalThis.fetch = fetch;
  });
  const seen = [];
  const says = (status, body) => {
    globalThis.fetch = async (address, { body: sent }) => {
      seen.push([address, JSON.parse(sent)]);
      return new Response(body, { status });
    };
    return askSignIn("login", { email: "a@b.co" });
  };
  assert.deepEqual(await says(200, '{"ok":true,"accessToken":"x"}'), {
    ok: true,
    answer: { ok: true, accessToken: "x" },
  });
  assert.deepEqual(seen, [["/api/auth/login", { email: "a@b.co" }]]);
  assert.deepEqual(
    await says(400, '{"ok":false,"error":"No","code":"weak_password"}'),
    refused("weak_password"),
  );
  assert.deepEqual(await says(429, "{}"), refused("rate_limited"));
  assert.deepEqual(await says(502, "<html>"), refused("unreachable"));
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };
  assert.deepEqual(await askSignIn("login", {}), refused("unreachable"));
});

test("the page somebody wanted stays in the address, and only pages of BlueDeck", (t) => {
  browser(t, "?next=%2Fjobs%2F7%3Ffrom%3Dmail");
  const { keepingNextPage, readNextPage } = loadModule("app/lib/signIn.ts");
  assert.equal(readNextPage(), "/jobs/7?from=mail");
  assert.equal(
    keepingNextPage("/signup/crew", "/jobs/7?from=mail"),
    "/signup/crew?next=%2Fjobs%2F7%3Ffrom%3Dmail",
  );
  assert.equal(keepingNextPage("/signup", "/dashboard"), "/signup");
  for (const elsewhere of ["https://evil.example", "//evil.example", ""]) {
    window.location.search = `?next=${encodeURIComponent(elsewhere)}`;
    assert.equal(readNextPage(), "/dashboard", elsewhere);
  }
});

test("the login page asks for what it needs and nothing else", () => {
  const html = drawing({ language: "tr" }).draw(login[0], login[1], login[2]);
  assert.match(readable(html), /^Giriş yapın E-posta adresi Şifre/);
  assert.deepEqual(links(html), [
    ["Şifrenizi unuttunuz mu?", "/forgot-password"],
    ["Hesap açın", "/signup"],
  ]);
  assert.deepEqual(buttons(html), ["Şifreyi göster", "Giriş yap"]);
  assert.match(html, /autoComplete="username"[^>]*name="email"/i);
  assert.match(html, /autoComplete="current-password"/i);
});

test("a login opens the page somebody wanted", async (t) => {
  const page = open(t, login, { answer: tokens, search: "?next=%2Fjobs" });
  await page.send(right);
  assert.equal(page.made.action, "account_access");
  assert.deepEqual(page.made.requests, [
    [
      "login",
      {
        email: "mert@example.com",
        password: "Right-1!",
        captchaToken: "pass",
      },
    ],
  ]);
  assert.deepEqual(page.made.sessions, [
    { accessToken: "access", refreshToken: "refresh", staySignedIn: false },
  ]);
  assert.deepEqual(page.visited, [["replace", "/jobs"]]);
  assert.equal(page.find("Button")[0].props.pending, true, "until it is open");
});

test("a phone keeps the login, a computer only when the member says so", async (t) => {
  const phone = open(t, login, { answer: tokens, own: true });
  await phone.send(right);
  assert.equal(phone.made.sessions[0].staySignedIn, true);

  const computer = open(t, login, { answer: tokens });
  computer.find("Checkbox")[0].props.onChange(true);
  await computer.send(right);
  assert.equal(computer.made.sessions[0].staySignedIn, true);
});

test("a login says what is missing before it asks the service", async (t) => {
  const page = open(t, login);
  await page.send({ email: "mert@", password: "x" });
  assert.deepEqual(page.errors, [
    ["E-mail address", "Enter your e-mail address."],
  ]);
  await page.send({ email: "mert@example.com", password: "" });
  assert.deepEqual(page.errors, [["Password", "Enter your password."]]);
  assert.deepEqual(page.made.focused, ["email", "password"]);
  assert.deepEqual(page.made.requests, []);
});

test("a login that is refused says why and what helps", async (t) => {
  const said = async (options) => {
    const page = open(t, login, options);
    await page.send(right);
    assert.equal(page.find("Button")[0].props.pending, false);
    return page;
  };
  const why = async (code) => (await said({ answer: refused(code) })).problem;
  assert.match(await why("invalid_credentials"), /not correct/);
  assert.match(await why("rate_limited"), /wait/i);
  for (const code of ["unreachable", "service_unavailable", ""]) {
    assert.match(await why(code), /cannot be reached/, code);
  }
  for (const code of ["captcha_required", "captcha_failed"]) {
    assert.equal(await why(code), "The check failed.");
  }

  const weak = await said({ answer: refused("weak_password") });
  assert.equal(
    weak.find("FormError")[0].props.action.props.href,
    "/forgot-password",
  );
  const paused = await said({ answer: refused("account_suspended") });
  assert.equal(paused.find("FormError")[0].props.action.props.href, "/support");

  const blocked = await said({ pass: null });
  assert.equal(blocked.problem, "The check failed.");
  assert.deepEqual(blocked.made.requests, []);

  const full = await said({ answer: tokens, starts: false });
  assert.deepEqual(full.visited, [], "a browser that cannot keep a login");
  assert.ok(full.problem);
  assert.equal(full.made.renewed, 1);
});

test("who has not confirmed the address yet gets a new link", async (t) => {
  const page = open(t, login, {
    answer: refused("email_not_confirmed"),
    search: "?next=%2Fjobs",
  });
  await page.send(right);
  const [waiting] = page.find("ConfirmEmail");
  assert.equal(waiting.props.email, "mert@example.com");
  waiting.props.onLogin();
  assert.equal(page.find("input")[0].props.defaultValue, "mert@example.com");
});

test("the link can be sent again", async (t) => {
  const waiting = (options) =>
    open(
      t,
      [
        "app/components/signin/ConfirmEmail.tsx",
        "ConfirmEmail",
        { siteKey: "key", email: "mert@example.com" },
      ],
      { search: "?next=%2Fjobs", ...options },
    );
  const page = waiting({ answer: { ok: true, answer: {} } });
  await page.press("Send a new link");
  assert.deepEqual(page.made.requests, [
    [
      "resend-confirmation",
      { email: "mert@example.com", next: "/jobs", captchaToken: "pass" },
    ],
  ]);
  assert.deepEqual(page.made.told, ["A new link was sent."]);
  assert.equal(page.find("ButtonLink")[0].props.href, "/login?next=%2Fjobs");

  const soon = waiting({ answer: refused("rate_limited") });
  await soon.press("Send a new link");
  assert.match(soon.problem, /wait a minute/);
  const away = waiting({ answer: refused("unreachable") });
  await away.press("Send a new link");
  assert.match(away.problem, /could not be sent/);
  const blocked = waiting({ pass: null });
  await blocked.press("Send a new link");
  assert.equal(blocked.problem, "The check failed.");
});

test("a new account begins with its type", () => {
  const html = drawing({ language: "tr" }).draw(
    "app/signup/ChooseAccountType.tsx",
    "ChooseAccountType",
  );
  assert.deepEqual(
    links(html).map(([, address]) => address),
    [
      "/signup/crew",
      "/signup/captain",
      "/signup/owner",
      "/signup/management",
      "/login",
    ],
  );
});

test("only a member of the crew is asked for a position", () => {
  const form = (role) =>
    drawing().draw(...signup(role).slice(0, 2), signup(role)[2]);
  assert.match(
    readable(form("crew")),
    /Crew account Name and surname Position/,
  );
  for (const role of ["captain", "owner", "management"]) {
    assert.doesNotMatch(form(role), /<select/, role);
  }
  const names = links(form("crew"));
  assert.deepEqual(names.slice(0, 3), [
    ["Account types", "/signup"],
    ["Privacy Policy", "/privacy"],
    ["Terms of Use", "/terms"],
  ]);
});

const newMember = {
  fullName: " Deniz Ak ",
  email: "Deniz@Example.com",
  password: "Strong-Pass-1",
  accept: "on",
  website: "",
};

test("a sign-up sends what the service needs", async (t) => {
  const page = open(t, signup("captain"), {
    answer: { ok: true, answer: { needsEmailConfirmation: true } },
    search: "?next=%2Fhiring",
  });
  await page.send(newMember);
  assert.equal(page.made.action, "signup");
  const [[service, body]] = page.made.requests;
  assert.equal(service, "signup");
  const { legalAcceptance, ...account } = body;
  assert.deepEqual(account, {
    fullName: "Deniz Ak",
    role: "captain",
    position: "Captain",
    email: "deniz@example.com",
    password: "Strong-Pass-1",
    next: "/hiring",
    captchaToken: "pass",
    website: "",
  });
  assert.ok(legalAcceptance);
  assert.equal(page.part.now.type.name, "ConfirmEmail");
  assert.equal(page.part.now.props.email, "deniz@example.com");
});

test("a sign-up names the first thing that is missing", async (t) => {
  const page = open(t, signup("crew"));
  const lacking = async (change) => {
    await page.send({ ...newMember, ...change });
    return page.made.focused.at(-1);
  };
  assert.equal(await lacking({ fullName: "  " }), "fullName");
  assert.equal(await lacking({}), "position");
  page.find("PositionSelect")[0].props.onChange("Deckhand");
  assert.equal(await lacking({ email: "deniz" }), "email");
  assert.equal(await lacking({ password: "short" }), "password");
  const unread = { ...newMember };
  delete unread.accept;
  await page.send(unread);
  assert.equal(page.made.focused.at(-1), "accept");
  assert.equal(page.errors.length, 1);
  assert.deepEqual(page.made.requests, []);
});

test("a sign-up that is refused says why", async (t) => {
  const after = async (options) => {
    const page = open(t, signup("owner"), options);
    await page.send(newMember);
    return page;
  };
  const name = await after({ answer: refused("name_refused") });
  assert.deepEqual(
    name.errors.map(([field]) => field),
    ["Name and surname"],
  );
  assert.deepEqual(name.made.focused, ["fullName"]);
  const email = await after({ answer: refused("invalid_email") });
  assert.deepEqual(
    email.errors.map(([field]) => field),
    ["E-mail address"],
  );
  const weak = await after({ answer: refused("weak_password") });
  assert.deepEqual(
    weak.errors.map(([field]) => field),
    ["Password"],
  );
  for (const code of ["rate_limited", "unreachable", "signup_failed", ""]) {
    const page = await after({ answer: refused(code) });
    assert.ok(page.problem.length > 20, code);
    assert.equal(page.made.renewed, 1);
  }
  const blocked = await after({ pass: null });
  assert.equal(blocked.problem, "The check failed.");
});

test("a forgotten password never tells whether an account exists", async (t) => {
  const page = open(t, forgot, { answer: { ok: true, answer: {} } });
  await page.send({ email: "Mert@Example.com", website: "" });
  assert.equal(page.made.action, "forgot_password");
  assert.deepEqual(page.made.requests, [
    [
      "forgot-password",
      { email: "mert@example.com", captchaToken: "pass", website: "" },
    ],
  ]);
  const [sent] = page.find("EmptyState");
  assert.match(sent.props.children, /^If there is an account for mert@/);
  await page.press("Try again");
  assert.equal(page.find("form").length, 1);
});

test("a request for a new password can fail", async (t) => {
  const after = async (options, email = "mert@example.com") => {
    const page = open(t, forgot, options);
    await page.send({ email });
    return page;
  };
  const wrong = await after({}, "mert");
  assert.deepEqual(wrong.errors, [
    ["E-mail address", "Enter a valid e-mail address."],
  ]);
  assert.deepEqual(wrong.made.requests, []);
  const refusedAddress = await after({ answer: refused("invalid_email") });
  assert.equal(refusedAddress.errors.length, 1);
  assert.match(
    (await after({ answer: refused("rate_limited") })).problem,
    /wait/,
  );
  assert.match(
    (await after({ answer: refused("unreachable") })).problem,
    /cannot be reached/,
  );
  assert.equal(
    (await after({ answer: refused("captcha_failed") })).problem,
    "The check failed.",
  );
});

test("a member goes back to the settings, a visitor to the login", (t) => {
  const back = (user) =>
    open(t, forgot, { user }).find("SignInPage")[0].props.back.href;
  assert.equal(back(""), "/login");
  assert.equal(back("member-1"), "/settings");
});

test("a member who opens the login is sent on once, others stay", (t) => {
  const arrives = (user, props = { forGuests: true }) =>
    open(
      t,
      [
        "app/components/signin/SignInPage.tsx",
        "SignInPage",
        { title: "Log in", children: null, ...props },
      ],
      { user, search: "?next=%2Fjobs" },
    ).visited;
  assert.deepEqual(arrives("member-1"), [["router", "/jobs"]]);
  assert.deepEqual(arrives(""), []);
  assert.deepEqual(arrives(null), [], "not before it is known");
  assert.deepEqual(arrives("member-1", {}), [], "a page for everybody");
});

test("a login begins a session and forgets the one before", async (t) => {
  const stored = new Map([["bluedeck.auth.web-session-logout.v1", "old"]]);
  const kept = [];
  let refusal = null;
  globalThis.window = {
    localStorage: { removeItem: (key) => stored.delete(key) },
  };
  t.after(() => {
    delete globalThis.window;
  });
  const given = [];
  const { startWebBrowserSession } = loadModule(
    "app/lib/webBrowserSession.ts",
    {
      "app/lib/supabase.ts": {
        supabase: {
          auth: {
            async setSession(session) {
              given.push(session);
              return { error: refusal };
            },
          },
        },
      },
      "app/lib/clientStorageSecurity.ts": {},
      "app/lib/deviceCopies.ts": {},
      "app/lib/deviceNews.ts": {},
      "app/lib/ownDevice.ts": { chooseOwnDevice: (own) => kept.push(own) },
    },
  );
  const session = {
    accessToken: "access",
    refreshToken: "refresh",
    staySignedIn: true,
  };
  assert.equal(await startWebBrowserSession(session), true);
  assert.deepEqual(given, [
    { access_token: "access", refresh_token: "refresh" },
  ]);
  assert.deepEqual(kept, [true]);
  assert.equal(stored.size, 0);

  refusal = new Error("no storage");
  assert.equal(await startWebBrowserSession(session), false);
  assert.deepEqual(kept, [true], "nothing is remembered about a failed login");
});

test("links from before the sign-up had its own page still work", async () => {
  const { default: config } = loadModule("next.config.ts");
  const rules = (await config.redirects()).filter(
    ({ source }) => source === "/login",
  );
  const leadsTo = (query) => {
    for (const { has, destination } of rules) {
      const found = has.map(({ key, value }) =>
        new RegExp(`^${value}$`).exec(query[key] ?? ""),
      );
      if (found.some((match) => !match)) continue;
      const names = Object.assign({}, ...found.map(({ groups }) => groups));
      return destination.replace(/:(\w+)/, (_, name) => names[name]);
    }
    return "";
  };
  assert.equal(leadsTo({ mode: "signup", role: "captain" }), "/signup/captain");
  assert.equal(leadsTo({ mode: "signup", role: "pirate" }), "/signup");
  assert.equal(leadsTo({ mode: "signup" }), "/signup");
  assert.equal(leadsTo({ next: "/jobs" }), "");
});
