import assert from "node:assert/strict";
import test from "node:test";
import { buttons, drawing, readable } from "./helpers/drawing.mjs";
import { stage } from "./helpers/hooks.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const { browserName, errorPlace, errorSteps, errorText, isRobot } = loadModule(
  "app/lib/siteErrors.ts",
);

const site = "https://www.bluedeck.app";
const iPhone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

// What may be written down ----------------------------------------------------

test("a place is a kind of page, never the page of somebody", () => {
  for (const [path, place] of [
    ["/", "/"],
    ["", "/"],
    [
      "/yachts/6f0c2a7e-1d1e-4a52-9d7f-0a5f3c1b2d4e/crew?today=2027-01-01",
      "/yachts/…/crew",
    ],
    ["/find-crew/3A77719F", "/find-crew/…"],
    // Crew IDs without a letter, or that look like a word.
    ["/crew/84083320", "/crew/…"],
    ["/crew/abcdefab", "/crew/…"],
    ["/crew/tasks", "/crew/tasks"],
    ["/invitations/Zk3-_abcDEF#x", "/invitations/…"],
    ["/api/messages/[conversationId]", "/api/messages/[conversationId]"],
    ["/jobs/%C5%9Fef", "/jobs/…"],
    // The page is the same in both languages.
    ["/[lang]/jobs/[id]", "/jobs/[id]"],
    ["/[lang]", "/"],
    ["/tr/settings", "/settings"],
    ["/trips", "/trips"],
  ]) {
    assert.equal(errorPlace(path), place);
  }
  assert.ok(errorPlace(`/${"crew/".repeat(500)}`).length <= 200);
});

test("the words of a program stay, what came from a member goes", () => {
  for (const [text, kept] of [
    [
      "Cannot read properties of undefined (reading 'name')",
      "Cannot read properties of undefined (reading 'name')",
    ],
    [
      'relation "public.yacht_documents" does not exist',
      'relation "public.yacht_documents" does not exist',
    ],
    [
      'invalid input syntax for type uuid: "Mert"',
      'invalid input syntax for type uuid: "…"',
    ],
    // The text that was no JSON brings quotes of its own.
    [
      `Unexpected token '}', "{"name":"Mert","x":}" is not valid JSON`,
      `Unexpected token '}', "…" is not valid JSON`,
    ],
    [
      'JSON Parse error: Unexpected identifier "Mert"',
      'JSON Parse error: Unexpected identifier "…"',
    ],
    ["“Şef aranıyor” yazılamadı", '"…" yazılamadı'],
    [
      "mail to mert.isik@example.com failed, call +90 532 123 45 67",
      "mail to … failed, call …",
    ],
    [
      "https://x.supabase.co/object/sign/photos/a.jpg?token=eyJh is gone",
      "… is gone",
    ],
    [
      "user d7b3a87d-c794-48bf-87a0-ef26238dc49b is missing",
      "user … is missing",
    ],
    // The same fault, whatever the file was called in this version.
    [
      "Failed to load chunk /_next/static/chunks/0abc.js from module 812345",
      "Failed to load chunk … from module …",
    ],
    ["Security check failed (600010)", "Security check failed (600010)"],
  ]) {
    assert.equal(errorText(text), kept);
    assert.equal(errorText(kept), kept, "cleaning twice changes nothing");
  }
  assert.equal(errorText("Oh no ".repeat(900)).length, 500);
});

test("the last steps are read from every browser", () => {
  const chrome = `TypeError: x is not a function
    at onClick (${site}/_next/static/chunks/0abc.js:1:23456)
    at async Promise.all (index 0)
    at async ${site}/_next/static/chunks/1def.js:2:3
    at async Foo.bar (${site}/_next/static/chunks/1def.js?x=1:4:5)
    at Boom (/var/task/.next/server/chunks/ssr/[root-of-the-server]__0a@1b._.js:12:34)
    at Array.map (<anonymous>)
    at AsyncLocalStorage.run (node:internal/async_context_frame:63:14)`;
  assert.deepEqual(errorSteps(chrome), [
    "onClick (0abc.js:1:23456)",
    "1def.js:2:3",
    "Foo.bar (1def.js:4:5)",
    "Boom ([root-of-the-server]__0a@1b._.js:12:34)",
  ]);
  const safari = `onClick@${site}/_next/static/chunks/0abc.js:1:23456
[native code]
@${site}/_next/static/chunks/0abc.js:9:9
onClick/<@${site}/_next/static/chunks/0abc.js:3:3
onclick@${site}/find-crew/3A77719F:12:5`;
  const steps = [
    "onClick (0abc.js:1:23456)",
    "0abc.js:9:9",
    "onClick/< (0abc.js:3:3)",
  ];
  assert.deepEqual(errorSteps(safari), steps);
  // The server reads once more what a browser has read.
  assert.deepEqual(errorSteps(steps.join("\n")), steps);
  assert.equal(errorSteps(`f@${site}/a.js:1:1\n`.repeat(40)).length, 12);
});

test("nobody can keep the server busy with a long text", () => {
  const start = performance.now();
  for (const piece of [
    '"',
    '"JSON',
    "a",
    "a@",
    "1 ",
    "a://",
    "@a://",
    ":1:1",
  ]) {
    const text = piece.repeat(16_000 / piece.length);
    errorPlace(text);
    errorText(text);
    errorSteps(text);
  }
  assert.ok(performance.now() - start < 1_000);
});

test("a browser is named without what tells one device from another", () => {
  assert.equal(browserName(iPhone), "Safari 18, iPhone");
  assert.equal(
    browserName(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70",
    ),
    "Edge 131, Windows",
  );
  assert.equal(browserName(""), "Another browser");
  assert.equal(isRobot(iPhone), false);
  assert.equal(isRobot("Mozilla/5.0 (compatible; Googlebot/2.1)"), true);
});

// The browser -----------------------------------------------------------------

/** A page of BlueDeck and what it sends when something breaks. */
function page(t, { path = "/yachts/3A77719F", online = true } = {}) {
  const sent = [];
  const listeners = {};
  const previous = Object.fromEntries(
    ["window", "document", "navigator"].map((name) => [
      name,
      Object.getOwnPropertyDescriptor(globalThis, name),
    ]),
  );
  const given = {
    window: {
      location: { pathname: path },
      addEventListener: (name, listener) => (listeners[name] = listener),
    },
    document: { documentElement: { dataset: { build: "5e5e6c5" } } },
    navigator: { onLine: online },
  };
  for (const [name, value] of Object.entries(given)) {
    Object.defineProperty(globalThis, name, { value, configurable: true });
  }
  t.after(() => {
    for (const [name, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  t.mock.method(globalThis, "fetch", async (address, options) => {
    sent.push({ address, ...options, body: JSON.parse(options.body) });
    throw new TypeError("Failed to fetch");
  });
  loadModule("instrumentation-client.ts");
  return { sent, listeners };
}

/** An error the way a browser hands it over. */
const fault = (message, more = {}) =>
  Object.assign(new TypeError(message), {
    stack: `TypeError: ${message}\n    at onClick (${site}/_next/static/chunks/0abc.js:1:23)`,
    ...more,
  });

test("a page tells what broke, not on whose screen", async (t) => {
  const { sent, listeners } = page(t);
  listeners.error({ error: fault('"Mert Işık" is not a function') });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].address, "/api/site-errors");
  // Without the sign-in, and also when the page is left right away.
  assert.equal(sent[0].credentials, "omit");
  assert.equal(sent[0].keepalive, true);
  assert.equal(sent[0].headers.Authorization, undefined);
  assert.deepEqual(sent[0].body, {
    place: "/yachts/…",
    message: 'TypeError: "…" is not a function',
    detail: "onClick (0abc.js:1:23)",
    build: "5e5e6c5",
  });
});

test("the same fault is told once, and not more than five", (t) => {
  const { sent, listeners } = page(t);
  for (let time = 0; time < 3; time += 1) {
    listeners.unhandledrejection({ reason: fault("x is undefined") });
  }
  assert.equal(sent.length, 1);
  for (const name of ["a", "b", "c", "d", "e", "f"]) {
    listeners.error({ error: fault(`${name} is undefined`) });
  }
  assert.equal(sent.length, 5);
});

test("what is no fault of the site is not told", (t) => {
  const { sent, listeners } = page(t);
  const extension = `TypeError: x\n    at chrome-extension://abc/_next/x.js:1:2`;
  for (const error of [
    null,
    "a text",
    { message: "not an error" },
    fault("x", { stack: extension }),
    // A script that somebody pasted, or that a browser adds by itself.
    fault("x", { stack: `TypeError: x\n    at ${site}/crew/3A77719F:1:2` }),
    fault("The user aborted a request.", { name: "AbortError" }),
    fault("Failed to fetch"),
    fault("Load failed"),
    fault("NetworkError when attempting to fetch resource."),
    // The server has written it down already.
    fault("An error occurred in the Server Components render.", {
      digest: "1773706053",
    }),
  ]) {
    listeners.error({ error });
    listeners.unhandledrejection({ reason: error });
  }
  assert.deepEqual(sent, []);

  const offline = page(t, { online: false });
  offline.listeners.error({ error: fault("x is undefined") });
  assert.deepEqual(offline.sent, []);
});

// The server ------------------------------------------------------------------

/** The part that writes down failures of the server. */
function log(t, after = (work) => work()) {
  const saved = [];
  const lines = t.mock.method(console, "error", () => {});
  const server = loadModule("app/lib/siteErrorsServer.ts", {
    "next/server": { after },
    "app/lib/siteErrorStore.ts": {
      saveSiteError: async (...report) => saved.push(report),
    },
  });
  return {
    ...server,
    saved,
    lines: () => lines.mock.calls.map((call) => call.arguments),
  };
}

test("a failure is told to the administrators without the ids", (t) => {
  const later = [];
  const { noteFailure, saved, lines } = log(t, (work) => later.push(work));
  noteFailure(
    "yacht",
    "crew_not_loaded",
    { code: "42P01", message: 'relation "public.crew" does not exist' },
    { yachtId: "6f0c2a7e" },
  );
  // Nobody waits for it: it is stored once the answer is out.
  assert.deepEqual(saved, []);
  later.forEach((work) => work());
  assert.deepEqual(saved, [
    [
      "server",
      {
        place: "yacht",
        message: "crew_not_loaded (42P01)",
        detail: 'relation "public.crew" does not exist',
        build: "",
      },
    ],
  ]);
  assert.deepEqual(lines(), [
    [
      "[yacht]",
      {
        event: "crew_not_loaded",
        code: "42P01",
        message: 'relation "public.crew" does not exist',
        yachtId: "6f0c2a7e",
      },
    ],
  ]);
});

test("whatever fails can be written down, also outside of a request", (t) => {
  const { noteFailure, saved } = log(t, () => {
    throw new Error("`after` was called outside a request scope.");
  });
  noteFailure("deliveries", "keys_not_read");
  noteFailure("deliveries", "push_failed", new Error("socket hang up"));
  noteFailure("support", "check_failed", new Response("", { status: 503 }));
  noteFailure("blog", "photo_not_stored", "disk full");
  // "fetch failed" alone would tell nobody what to look for.
  noteFailure(
    "sign-in",
    "no_answer",
    new TypeError("fetch failed", {
      cause: { code: "ECONNRESET", message: "read ECONNRESET" },
    }),
  );
  assert.deepEqual(
    saved.map(([, { message, detail }]) => [message, detail]),
    [
      ["keys_not_read", ""],
      ["push_failed", "socket hang up"],
      ["check_failed (503)", ""],
      ["photo_not_stored", "disk full"],
      ["no_answer (ECONNRESET)", "fetch failed: read ECONNRESET"],
    ],
  );
});

test("what no page and no route catches is written down by the framework", async (t) => {
  const { noteServerError, saved } = log(t);
  const { onRequestError } = loadModule("instrumentation.ts", {
    "app/lib/siteErrorsServer.ts": { noteServerError },
  });
  const error = Object.assign(new RangeError("Too much for mert@example.com"), {
    stack: "RangeError: x\n    at Page (/var/task/.next/server/a.js:1:2)",
  });
  // The address and the headers of the request are nobody's business.
  await onRequestError(
    error,
    { path: "/jobs/6f0c?note=Mert", method: "GET", headers: { cookie: "x" } },
    {
      routePath: "/[lang]/jobs/[id]",
      routerKind: "App Router",
      routeType: "render",
    },
  );
  await noteServerError("a text", "/api/jobs");
  const reason = { code: "57014", message: "canceling statement" };
  await noteServerError(
    Object.assign(new Error("No articles", { cause: reason }), { stack: "" }),
    "/blog",
  );
  await noteServerError(
    Object.assign(new Error("gone"), { name: "ResponseAborted" }),
    "/",
  );
  assert.deepEqual(saved, [
    [
      "server",
      {
        place: "/jobs/[id]",
        message: "RangeError: Too much for …",
        detail: "Page (a.js:1:2)",
        build: "",
      },
    ],
    [
      "server",
      { place: "/api/jobs", message: "Error: a text", detail: "", build: "" },
    ],
    [
      "server",
      {
        place: "/blog",
        message: "Error: No articles (57014)",
        detail: "canceling statement",
        build: "",
      },
    ],
  ]);
});

test("the answer to a broken page does not wait for the list", async (t) => {
  const hosting = Symbol.for("@next/request-context");
  t.after(() => delete globalThis[hosting]);
  let written;
  const noteServerError = () => new Promise((done) => (written = done));
  const { onRequestError } = loadModule("instrumentation.ts", {
    "app/lib/siteErrorsServer.ts": { noteServerError },
  });
  const about = { routePath: "/jobs" };

  // Vercel keeps the program awake for what it is given.
  const kept = [];
  globalThis[hosting] = { get: () => ({ waitUntil: (w) => kept.push(w) }) };
  await onRequestError(new Error("x"), {}, about);
  assert.equal(kept.length, 1);
  let over = false;
  void kept[0].then(() => (over = true));
  await new Promise(setImmediate);
  assert.equal(over, false);
  written();
  await kept[0];

  // Anywhere else there is only the time until the answer.
  globalThis[hosting] = { get: () => undefined };
  written = undefined;
  const waits = onRequestError(new Error("x"), {}, about);
  while (!written) await new Promise(setImmediate);
  written();
  await waits;
  assert.equal(kept.length, 1);
});

test("the list survives when everything fails at once", async (t) => {
  const calls = [];
  let answer = async () => ({ error: null });
  const load = () =>
    loadModule("app/lib/siteErrorStore.ts", {
      "@supabase/supabase-js": {
        createClient: () => ({
          rpc: (name, args) => ({
            abortSignal: () => (calls.push({ name, args }), answer()),
          }),
        }),
      },
    });
  const settings = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ];
  const before = settings.map((name) => [name, process.env[name]]);
  t.after(() => {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const report = { place: "/", message: "x", detail: "y", build: "z" };

  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  await load().saveSiteError("server", report);
  assert.deepEqual(calls, []);

  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  const { saveSiteError } = load();
  await saveSiteError("browser", report);
  assert.deepEqual(calls, [
    {
      name: "bluedeck_note_site_error",
      args: {
        p_side: "browser",
        p_place: "/",
        p_message: "x",
        p_detail: "y",
        p_build: "z",
      },
    },
  ]);
  // The database is what fails: nobody hears of that.
  answer = async () => {
    throw new Error("fetch failed");
  };
  for (let time = 0; time < 100; time += 1) {
    await saveSiteError("browser", report);
  }
  assert.equal(calls.length, 60);
  // What browsers send leaves the room of the server alone.
  for (let time = 0; time < 100; time += 1) {
    await saveSiteError("server", report);
  }
  assert.equal(calls.length, 120);
});

// The addresses ---------------------------------------------------------------

test("only a page of BlueDeck can tell, and only so often", async () => {
  const saved = [];
  const { POST } = loadModule("app/api/site-errors/route.ts", {
    "app/lib/siteErrorStore.ts": {
      saveSiteError: async (...report) => saved.push(report),
    },
  });
  const report = {
    place: "/crew/3A77719F",
    message: 'x "Mert"',
    detail: `f@${site}/_next/a.js:1:2\nsecret of mert@example.com`,
    build: "5e5e6c5",
  };
  const tell = (body = report, headers = {}) =>
    POST(
      new Request(`${site}/api/site-errors`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": iPhone,
          origin: site,
          "sec-fetch-site": "same-origin",
          ...headers,
        },
        body: JSON.stringify(body),
      }),
    );

  const elsewhere = await tell(report, {
    origin: "https://attacker.example",
    "sec-fetch-site": "cross-site",
  });
  assert.equal(elsewhere.status, 403);
  for (const wrong of [
    { ...report, message: "" },
    { ...report, detail: 7 },
    { ...report, build: undefined },
    {},
  ]) {
    assert.equal((await tell(wrong)).status, 400);
  }
  assert.deepEqual(saved, []);

  assert.equal((await tell()).status, 204);
  // It is cleaned once more: anybody can write anything into it.
  assert.deepEqual(saved, [
    [
      "browser",
      {
        place: "/crew/…",
        message: 'x "…"',
        detail: "Safari 18, iPhone\nf (a.js:1:2)",
        build: "5e5e6c5",
      },
    ],
  ]);
  assert.equal((await tell({ ...report, build: "<b>x</b>" })).status, 204);
  assert.equal(saved[1][1].build, "");
  const robot = { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" };
  assert.equal((await tell(report, robot)).status, 204);
  assert.equal(saved.length, 2);

  let refused = 0;
  for (let time = 0; time < 20; time += 1) {
    refused += (await tell()).status === 429;
  }
  assert.ok(refused >= 5);
  assert.ok(saved.length <= 20);
});

const admin = "11111111-1111-4111-8111-111111111111";
const errorId = "60000000-0000-4000-8000-00000000000e";

test("only an administrator reads the list and takes something off it", async (t) => {
  t.mock.method(console, "error", () => {});
  const open = (path, answer) => {
    const database = fakeDatabase({}, { onRpc: () => answer });
    const route = loadModule(
      `app/api/admin/${path}/route.ts`,
      signedInMocks(database),
    );
    return async (method, userId = admin, id = errorId) => {
      const response = await route[method](memberRequest(method, { userId }), {
        params: Promise.resolve({ errorId: id }),
      });
      assert.match(response.headers.get("cache-control"), /private.*no-store/);
      return {
        status: response.status,
        ...(await response.json()),
        rpcs: database.rpcs,
      };
    };
  };
  const errors = [{ id: errorId }];
  const list = await open("site-errors", { data: errors, error: null })("GET");
  assert.deepEqual([list.status, list.errors], [200, errors]);
  assert.deepEqual(list.rpcs, [
    { name: "bluedeck_list_site_errors", args: { p_admin_user_id: admin } },
  ]);
  const gone = await open("site-errors/[errorId]", {
    data: true,
    error: null,
  })("DELETE");
  assert.equal(gone.status, 200);
  assert.deepEqual(gone.rpcs, [
    {
      name: "bluedeck_forget_site_error",
      args: { p_admin_user_id: admin, p_error_id: errorId },
    },
  ]);

  const denied = { data: null, error: { code: "42501", message: "No" } };
  for (const [path, method] of [
    ["site-errors", "GET"],
    ["site-errors/[errorId]", "DELETE"],
  ]) {
    const curious = await open(path, denied)(method);
    assert.deepEqual(
      [curious.status, curious.code],
      [403, "administrator_only"],
    );
    const visitor = await open(path, denied)(method, "");
    assert.deepEqual([visitor.status, visitor.rpcs], [401, []]);
  }
  const wrong = await open("site-errors/[errorId]", denied)(
    "DELETE",
    admin,
    "x",
  );
  assert.deepEqual([wrong.status, wrong.rpcs], [400, []]);
});

// The page of the administrators ----------------------------------------------

const met = {
  id: errorId,
  side: "server",
  place: "yacht",
  message: "crew_not_loaded (42P01)",
  detail: 'relation "public.crew" does not exist',
  build: "5e5e6c5d1ecb",
  times: 3,
  firstAt: "2026-12-27T08:00:00Z",
  lastAt: "2026-12-28T08:00:00Z",
};

test("the list says what broke, where and how often", () => {
  const draw = (answer, language = "tr") => {
    const { draw: drawPage, MemberApiError } = drawing({
      language,
      answers: { "/api/admin/site-errors": answer },
    });
    const html = drawPage(
      "app/[lang]/admin/site-errors/SiteErrorsPage.tsx",
      "SiteErrorsPage",
    );
    return { html, text: readable(html), MemberApiError };
  };
  const { html, text } = draw({ errors: [met, { ...met, id: "b", times: 1 }] });
  assert.match(text, /Site hataları/);
  assert.match(text, /crew_not_loaded \(42P01\) yacht · .* 3 kez/);
  assert.equal(text.match(/ kez/g).length, 1);
  assert.equal(buttons(html).length, 2);
  assert.match(draw({ errors: [] }).text, /Bozuk bir şey yok/);
  assert.match(draw({ errors: [] }, "en").text, /Nothing is broken/);
  const { MemberApiError } = draw(undefined);
  assert.match(
    draw(new MemberApiError("No", 403, "administrator_only")).text,
    /Bu sayfa BlueDeck yöneticileri içindir/,
  );
});

test("an entry can be copied, and taken off the list", async () => {
  const { react, show } = stage();
  const asked = [];
  const changes = [];
  const copies = [];
  const told = [];
  let failing = false;
  const { SiteErrorDialog } = loadModule(
    "app/[lang]/admin/site-errors/SiteErrorDialog.tsx",
    {
      react,
      "app/components/LanguageProvider.tsx": {
        useLanguage: () => ({ language: "tr" }),
      },
      "app/components/ui/useCopy.ts": {
        useCopy: () => ({ copied: false, copy: (text) => copies.push(text) }),
      },
      "app/lib/feedback.ts": {
        notify: { success: (text) => told.push(text) },
      },
      "app/lib/memberApi.ts": {
        memberApi: async (...request) => {
          asked.push(request);
          if (failing) throw new Error("no connection");
        },
        memberApiMessage: () => "Please try again.",
        changeMemberData: (path, change) =>
          changes.push([path, change({ errors: [met, { id: "other" }] })]),
        refreshMemberData: (path) => changes.push([path]),
      },
    },
  );
  let closed = 0;
  const dialog = show(() =>
    SiteErrorDialog({ fault: met, onClose: () => (closed += 1) }),
  );
  const [copy, takeOff] = dialog.now.props.footer.props.children;

  copy.props.onClick();
  // Everything somebody needs to mend it.
  assert.equal(
    copies[0],
    `crew_not_loaded (42P01)
server: yacht
3 times, 2026-12-27T08:00:00Z to 2026-12-28T08:00:00Z
version 5e5e6c5d1ecb
relation "public.crew" does not exist`,
  );

  failing = true;
  takeOff.props.onClick();
  await new Promise(setImmediate);
  assert.equal(closed, 0);
  assert.equal(dialog.now.props.busy, false);
  failing = false;
  dialog.now.props.footer.props.children[1].props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(asked.at(-1), [
    `/api/admin/site-errors/${errorId}`,
    { method: "DELETE" },
  ]);
  // It leaves the list at once, and the number on the page before.
  assert.deepEqual(changes, [
    ["/api/admin/site-errors", { errors: [{ id: "other" }] }],
    ["/api/admin/overview"],
  ]);
  assert.equal(closed, 1);
  assert.match(told[0], /Listeden silindi/);
});
