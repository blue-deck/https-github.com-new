import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const pageExists = (address) =>
  existsSync(
    new URL(
      `../app${address === "/" ? "" : address.split(/[?#]/)[0]}/page.tsx`,
      import.meta.url,
    ),
  );

const { supportTopics } = loadModule("app/support/questions.ts");

test("both languages answer the same questions", () => {
  const outline = (language) =>
    supportTopics[language].map((topic) => [
      topic.id,
      topic.questions.map(({ link }) => link?.href),
    ]);
  assert.deepEqual(outline("tr"), outline("en"));

  for (const language of ["en", "tr"]) {
    const questions = supportTopics[language].flatMap(
      (topic) => topic.questions,
    );
    assert.equal(
      new Set(questions.map(({ question }) => question)).size,
      questions.length,
    );
    for (const { question, answer, link } of questions) {
      // Short enough to be read on a phone without scrolling.
      assert.ok(answer.length < 330, question);
      if (link) assert.ok(pageExists(link.href), link.href);
    }
  }
});

const support = (language, account, answers) => {
  const page = drawing({ language, account, answers });
  return {
    page,
    html: page.draw("app/support/SupportPage.tsx", "SupportPage", {
      siteKey: "key",
    }),
  };
};
const fields = (html) =>
  [...html.matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/g)].map(
    ([, name]) => name,
  );

test("a member writes only a subject and a message", () => {
  const { html } = support("tr", signedIn("crew"), {
    "/api/account": { email: "elif@example.invalid" },
  });
  assert.deepEqual(fields(html), ["topic", "message"]);
  assert.match(
    readable(html),
    /Yanıtımızı elif@example\.invalid adresine göndeririz\./,
  );
  assert.ok(buttons(html).includes("Mesajı gönder"));
});

test("a visitor also says who writes, and nothing private is asked for", () => {
  const { page, html } = support("en", { status: "signed-out" });
  assert.deepEqual(fields(html), ["name", "email", "topic", "message"]);
  assert.deepEqual(page.requested.filter(Boolean), []);
  assert.ok(
    links(html).some(([, href]) => href === "mailto:info@bluedeck.app"),
  );
  // The questions can be opened without any script.
  assert.equal(
    html.match(/<details/g).length,
    supportTopics.en.flatMap((topic) => topic.questions).length,
  );
});

test("while the account is being checked no form is offered", () => {
  const { html } = support("en", { status: "checking" });
  assert.deepEqual(fields(html), []);
});

const member = "11111111-1111-4111-8111-111111111111";

/** The route a member writes through, with what the database answers. */
function route(answer = { data: "id", error: null }, account = {}) {
  const database = fakeDatabase({}, { onRpc: () => answer });
  const { POST } = loadModule("app/api/support/route.ts", {
    ...signedInMocks(database, {
      email: "elif@example.invalid",
      user_metadata: { full_name: "Elif Kaya" },
      ...account,
    }),
  });
  return {
    database,
    send: (body, userId = member) =>
      POST(memberRequest("POST", { userId, body })),
  };
}
const message = { topic: "account", message: " Merhaba ", language: "tr" };

test("a message carries the name and the address of the account", async () => {
  const api = route();
  const response = await api.send({
    ...message,
    // Nobody writes in the name of somebody else.
    name: "Somebody Else",
    email: "else@example.invalid",
  });
  assert.equal(response.status, 200);
  assert.deepEqual(api.database.rpcs, [
    {
      name: "submit_contact_message",
      args: {
        p_name: "Elif Kaya",
        p_email: "elif@example.invalid",
        p_topic: "account",
        p_message: "Merhaba",
        p_language: "tr",
      },
    },
  ]);

  const nameless = route(undefined, { user_metadata: {} });
  await nameless.send(message);
  assert.equal(nameless.database.rpcs[0].args.p_name, "elif@example.invalid");
});

test("an unfinished message is not sent", async (t) => {
  for (const [body, code] of [
    [{ ...message, message: "  " }, "invalid_message"],
    [{ ...message, message: undefined }, "invalid_message"],
    [{ ...message, topic: "weather" }, "invalid_topic"],
  ]) {
    const api = route();
    const response = await api.send(body);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, code);
    assert.deepEqual(api.database.rpcs, []);
  }
  const visitor = route();
  assert.equal((await visitor.send(message, "")).status, 401);
  assert.deepEqual(visitor.database.rpcs, []);

  t.mock.method(console, "error", () => {});
  for (const [code, status] of [
    ["P0001", 429],
    ["XX000", 500],
  ]) {
    const api = route({ data: null, error: { code, message: "Private" } });
    const response = await api.send(message);
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /Private/);
  }
});

test("the old address of the contact page still works", () => {
  assert.match(
    read("next.config.ts"),
    /source: "\/contact",\s+destination: "\/support",\s+permanent: true/,
  );
  assert.equal(pageExists("/contact"), false);
  for (const path of [
    "app/components/PublicSiteChrome.tsx",
    "app/components/AccountMenu.tsx",
    "app/sitemap.ts",
    "app/robots.ts",
  ]) {
    assert.match(read(path), /"\/support"/, path);
    assert.doesNotMatch(read(path), /"\/contact"/, path);
  }
});
