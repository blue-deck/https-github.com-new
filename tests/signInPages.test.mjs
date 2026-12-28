import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deviceStorage } from "./helpers/device.mjs";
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
  globalThis.document = { activeElement: null };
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
    delete globalThis.document;
    globalThis.FormData = FormData;
  });
  return visited;
}

/**
 * A sign-in page in use. `answer` is what the service says, `pass` what the
 * security check gives, `starts` what becomes of the session. `send(fields)`
 * fills the form in and sends it.
 */
function open(
  t,
  [path, name, props = {}],
  {
    answer,
    pass = "pass",
    search,
    user = "",
    starts = "started",
    lasting = true,
    own = false,
  } = {},
) {
  const visited = browser(t, search);
  const made = {
    requests: [],
    sessions: [],
    focused: [],
    told: [],
    started: 0,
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
          start: () => (made.started += 1),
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
      hasLastingSession: () => lasting,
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
    /**
     * The program of the page arrives, and somebody has already used the form:
     * `sent` for who has pressed the button, `begun` for who is still typing.
     */
    async arrive(fields, { sent = false, begun = false } = {}) {
      const presses = [];
      const form = {
        fields,
        dataset: { early: sent ? "sent" : "" },
        contains: () => begun,
        requestSubmit: () => presses.push(true),
      };
      page.find("form")[0].props.ref(form);
      assert.deepEqual(presses, [], "not before the page knows what was typed");
      await new Promise((resolve) => setTimeout(resolve));
      return { form, presses: presses.length };
    },
  };
  return page;
}

const refused = (code, wait = 0) => ({ ok: false, code, wait });
const login = [
  "app/[lang]/login/LoginForm.tsx",
  "LoginForm",
  { siteKey: "key" },
];
const signup = (role) => [
  "app/[lang]/signup/[type]/SignupForm.tsx",
  "SignupForm",
  { role, siteKey: "key" },
];
const forgot = [
  "app/[lang]/forgot-password/ForgotPassword.tsx",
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
  const says = (status, body, headers) => {
    globalThis.fetch = async (address, { body: sent }) => {
      seen.push([address, JSON.parse(sent)]);
      return new Response(body, { status, headers });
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
  assert.deepEqual(
    await says(429, "{}", { "retry-after": "90" }),
    refused("rate_limited", 90),
  );
  assert.deepEqual(await says(502, "<html>"), refused("unreachable"));
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };
  assert.deepEqual(await askSignIn("login", {}), refused("unreachable"));
});

test("who has tried too often reads how long to wait", () => {
  const { tooManyAttempts } = loadModule("app/lib/tooManyAttempts.ts");
  const says = (seconds) =>
    ["en", "tr"].map((language) => tooManyAttempts(seconds, language));
  for (const [seconds, english, turkish] of [
    [0, /wait a few minutes and try again\.$/, /birkaç dakika bekleyip/],
    [40, /try again in a minute\.$/, /Bir dakika sonra/],
    [61, /try again in 2 minutes\.$/, /2 dakika sonra/],
    [1_740, /try again in 29 minutes\.$/, /29 dakika sonra/],
    [3_550, /try again in about an hour\.$/, /Yaklaşık bir saat sonra/],
  ]) {
    const [en, tr] = says(seconds);
    assert.match(en, english);
    assert.match(tr, turkish);
  }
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
    ["Email address", "Enter your email address."],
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
  const often = await said({ answer: refused("rate_limited", 300) });
  assert.match(often.problem, /try again in 5 minutes/);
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

  for (const [starts, text] of [
    ["not_kept", /does not let BlueDeck keep you logged in/],
    ["unreachable", /cannot be reached/],
  ]) {
    const page = await said({ answer: tokens, starts });
    assert.deepEqual(page.visited, [], starts);
    assert.match(page.problem, text);
    assert.equal(page.made.renewed, 1);
  }
});

test("what was typed before the page was ready is not lost", async (t) => {
  const login_ = open(t, login, { answer: tokens });
  const { form } = await login_.arrive({
    email: " mert@example.com ",
    password: "Right-1!",
    stay: "on",
  });
  assert.equal(login_.find("Checkbox")[0].props.checked, true);
  assert.equal(login_.signIn.typedEmail(), "mert@example.com");
  assert.equal("early" in form.dataset, false, "from now on it sends itself");

  const crew = open(t, signup("crew"));
  await crew.arrive({ position: "Deckhand", password: "Strong-Pass-1" });
  assert.equal(crew.find("PositionSelect")[0].props.value, "Deckhand");
  assert.equal(crew.find("PasswordInput")[0].props.value, "Strong-Pass-1");
  assert.equal(crew.made.started, 0);

  // The position of a captain is no question.
  const captain = open(t, signup("captain"), {
    answer: { ok: true, answer: {} },
  });
  await captain.arrive({ password: "" }, { begun: true });
  assert.equal(captain.made.started, 1, "the check begins for who is typing");
  await captain.send(newMember);
  assert.equal(captain.made.requests[0][1].position, "Captain");

  const password = open(t, forgot);
  await password.arrive({ email: "mert@example.com" }, { begun: true });
  assert.equal(password.made.started, 1);
});

test("a button that was pressed too early counts once the page is ready", async (t) => {
  const page = open(t, login, { answer: tokens });
  assert.equal((await page.arrive(right)).presses, 0);
  const { form, presses } = await page.arrive(right, { sent: true });
  assert.equal(presses, 1);
  // React hands the same form over again now and then.
  page.find("form")[0].props.ref(null);
  page.find("form")[0].props.ref(form);
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal("early" in form.dataset, false);
});

test("until then the form waits, and a password never gets into the address", () => {
  const source = readFileSync("app/[lang]/layout.tsx", "utf8");
  const [, script] = source.match(/beforeFirstPaint = `([^`]+)`/);
  const heard = {};
  const document = {
    addEventListener: (name, listener, capture) => {
      assert.equal(capture, true);
      heard[name] = listener;
    },
    documentElement: { dataset: {} },
  };
  new Function("document", "localStorage", "window", script)(document, {}, {});
  const send = (dataset) => {
    let held = false;
    heard.submit({
      target: { dataset },
      preventDefault: () => (held = true),
    });
    return held;
  };
  const early = { early: "" };
  assert.equal(send(early), true);
  assert.deepEqual(early, { early: "sent" });
  assert.equal(send({}), false, "every other form is sent as always");

  for (const [path, name, props] of [login, signup("crew"), forgot]) {
    const [form] = drawing()
      .draw(path, name, props)
      .match(/<form [^>]*>/);
    assert.match(form, / data-early="" /, path);
    assert.match(form, / method="post"/, "also without that script");
  }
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
  assert.deepEqual(page.visited, []);
  await page.press("Send a new link");
  assert.deepEqual(page.made.requests, [
    [
      "resend-confirmation",
      { email: "mert@example.com", next: "/jobs", captchaToken: "pass" },
    ],
  ]);
  assert.deepEqual(page.made.told, ["The link is on its way."]);
  assert.equal(page.find("ButtonLink")[0].props.href, "/login?next=%2Fjobs");

  const soon = waiting({ answer: refused("rate_limited", 3_000) });
  await soon.press("Send a new link");
  assert.match(soon.problem, /in about an hour/);
  const away = waiting({ answer: refused("unreachable") });
  await away.press("Send a new link");
  assert.match(away.problem, /could not be sent/);
  const blocked = waiting({ pass: null });
  await blocked.press("Send a new link");
  assert.equal(blocked.problem, "The check failed.");

  // The link was opened in another window, and the login followed there.
  assert.deepEqual(waiting({ user: "member-1" }).visited, [
    ["router", "/jobs"],
  ]);
});

test("a new account begins with its type", () => {
  const html = drawing({ language: "tr" }).draw(
    "app/[lang]/signup/ChooseAccountType.tsx",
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
    ["Email address"],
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
    ["Email address", "Enter a valid email address."],
  ]);
  assert.deepEqual(wrong.made.requests, []);
  const refusedAddress = await after({ answer: refused("invalid_email") });
  assert.equal(refusedAddress.errors.length, 1);
  assert.match(
    (await after({ answer: refused("rate_limited") })).problem,
    /wait a few minutes/,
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
  const arrives = (user, props = { forGuests: true }, more = {}) =>
    open(
      t,
      [
        "app/components/signin/SignInPage.tsx",
        "SignInPage",
        { title: "Log in", children: null, ...props },
      ],
      { user, search: "?next=%2Fjobs", ...more },
    ).visited;
  assert.deepEqual(arrives("member-1"), [["router", "/jobs"]]);
  assert.deepEqual(arrives(""), []);
  assert.deepEqual(arrives(null), [], "not before it is known");
  assert.deepEqual(arrives("member-1", {}), [], "a page for everybody");
  assert.deepEqual(
    arrives("member-1", undefined, { lasting: false }),
    [],
    "a login that is over, or that the browser does not keep",
  );
});

const passOf = (sessionId) =>
  `head.${Buffer.from(JSON.stringify({ session_id: sessionId })).toString("base64url")}.sign`;
const ours = "70000000-0000-4000-8000-0000000000aa";
const before = "70000000-0000-4000-8000-0000000000bb";

/**
 * The moment after a login. `keeps(session, storage)` is what the sign-in
 * program makes of the new session.
 */
function beginning(t, keeps) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const storage = deviceStorage({
    "bluedeck.auth.web-session-logout.v1": "old",
  });
  globalThis.window = { localStorage: storage };
  t.after(() => {
    delete globalThis.window;
  });
  const did = [];
  const { startWebBrowserSession } = loadModule(
    "app/lib/webBrowserSession.ts",
    {
      "app/lib/supabase.ts": {
        readPersistedSupabaseBrowserSession: () => ({
          accessToken: storage.session ?? "",
        }),
        supabase: {
          auth: {
            setSession: async (session) => keeps(session, storage),
            signOut: async ({ scope }) => did.push(["log out", scope]),
          },
        },
      },
      "app/lib/clientStorageSecurity.ts": {},
      "app/lib/deviceCopies.ts": {},
      "app/lib/deviceNews.ts": {},
      "app/lib/ownDevice.ts": {
        chooseOwnDevice: (own) => did.push(["own", own]),
      },
    },
  );
  return {
    did,
    storage,
    begun: startWebBrowserSession({
      accessToken: passOf(ours),
      refreshToken: "refresh",
      staySignedIn: true,
    }),
  };
}

test("a login begins a session and forgets the one before", async (t) => {
  const given = [];
  const { begun, did, storage } = beginning(t, (session, kept) => {
    given.push(session);
    kept.session = session.access_token;
    return { error: null };
  });
  assert.equal(await begun, "started");
  assert.deepEqual(given, [
    { access_token: passOf(ours), refresh_token: "refresh" },
  ]);
  assert.deepEqual(did, [["own", true]]);
  assert.deepEqual(Object.keys(storage), ["session"]);
});

test("a browser that keeps nothing does not pretend to log anybody in", async (t) => {
  const full = beginning(t, () => {
    throw new DOMException("No space", "QuotaExceededError");
  });
  assert.equal(await full.begun, "not_kept");
  assert.deepEqual(full.did.at(-1), ["log out", "local"]);
});

test("a login that only this page knows is ended again", async (t) => {
  const { begun, did } = beginning(t, () => ({ error: null }));
  assert.equal(await begun, "not_kept");
  assert.deepEqual(did.at(-1), ["log out", "local"]);
});

test("a login on a bad connection ends with an answer", async (t) => {
  const refusal = beginning(t, () => ({ error: new Error("offline") }));
  assert.equal(await refusal.begun, "unreachable");
});

test("nobody waits for ever for a session", async (t) => {
  const silent = beginning(t, () => new Promise(() => {}));
  await settle();
  t.mock.timers.tick(20_000);
  assert.equal(await silent.begun, "unreachable");
  assert.deepEqual(silent.did, [["own", true]], "it can still begin later");
});

test("another window that pushes in between does not spoil a login", async (t) => {
  // The other window takes the lock over; the session begins all the same.
  let finish;
  const { begun } = beginning(t, (session, kept) => {
    kept.session = passOf(before);
    finish = () => (kept.session = session.access_token);
    throw new DOMException("Lock was stolen", "AbortError");
  });
  await settle();
  t.mock.timers.tick(250);
  await settle();
  finish();
  t.mock.timers.tick(250);
  assert.equal(await begun, "started");
});

test("a login that was pushed out for good says so", async (t) => {
  const { begun } = beginning(t, () => {
    throw new DOMException("Lock was stolen", "AbortError");
  });
  for (let time = 0; time < 81; time += 1) {
    await settle();
    t.mock.timers.tick(250);
  }
  assert.equal(await begun, "unreachable");
});

test("only a login that lasts leads on from the login page", (t) => {
  const storage = deviceStorage();
  globalThis.window = { localStorage: storage };
  t.after(() => {
    delete globalThis.window;
  });
  let accessToken = "";
  const { hasLastingSession } = loadModule("app/lib/webBrowserSession.ts", {
    "app/lib/supabase.ts": {
      readPersistedSupabaseBrowserSession: () => ({ accessToken }),
    },
    "app/lib/clientStorageSecurity.ts": {},
    "app/lib/deviceCopies.ts": {},
    "app/lib/deviceNews.ts": {},
    "app/lib/ownDevice.ts": {},
  });
  assert.equal(hasLastingSession(), false, "the browser keeps none");
  accessToken = passOf(ours);
  assert.equal(hasLastingSession(), true);
  const endOf = (sessionId) =>
    JSON.stringify({
      version: 1,
      sessionId,
      loggedOutAt: Date.now(),
      reason: "manual",
    });
  storage["bluedeck.auth.web-session-logout.v1"] = endOf(before);
  assert.equal(hasLastingSession(), true);
  storage["bluedeck.auth.web-session-logout.v1"] = endOf(ours);
  assert.equal(hasLastingSession(), false, "it was ended a moment ago");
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
