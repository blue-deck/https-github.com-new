import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import { articleDocument } from "./helpers/blog.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const member = "11111111-1111-4111-8111-111111111111";
const id = "33333333-3333-4333-8333-333333333333";
const secret = "Private words";

function articleForm() {
  const form = new FormData();
  form.set("version", "1");
  form.set("document", JSON.stringify(articleDocument()));
  return form;
}

/** What each address takes when something is to be changed. */
const changes = {
  "blog POST": { title: "A new article", language: "en" },
  "blog/[articleId] PUT": articleForm(),
  "blog/[articleId] PATCH": { version: 1, action: "unpublish" },
  "blog/[articleId] DELETE": undefined,
  "contact-messages/[messageId] PATCH": { action: "read" },
  "mail-service PUT": { key: "x".repeat(40), language: "tr" },
  "mail-service DELETE": undefined,
  "reports/[reportId] PATCH": { decision: "no_problem" },
  "site-errors/[errorId] DELETE": undefined,
  "yachts/[id] PATCH": { paused: true, reason: "A reason" },
};
const shown = [
  "blog GET",
  "blog/[articleId] GET",
  "contact-messages GET",
  "mail-service GET",
  "overview GET",
  "reports GET",
  "site-errors GET",
  "yachts GET",
];

/** Every address of the administration with a request somebody could send. */
const requests = readdirSync(new URL("../app/api/admin/", import.meta.url), {
  recursive: true,
})
  .filter((file) => file.endsWith("route.ts"))
  .flatMap((file) => {
    const path = file.slice(0, -"/route.ts".length);
    const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"];
    const route = loadModule(`app/api/admin/${file}`, signedInMocks({}));
    return methods
      .filter((method) => route[method])
      .map((method) => ({ path, method, name: `${path} ${method}` }));
  });

/** Sends it to a database that knows administrators by its own rules. */
async function ask({ path, method, name }, options, account) {
  const database = fakeDatabase(
    {
      contact_messages: [{ id, status: "unread", message: secret }],
      blog_posts: [
        {
          id,
          status: "published",
          version: 1,
          draft: articleDocument({ author: secret }),
          published: articleDocument(),
        },
      ],
    },
    {
      onRpc: () => ({
        data: null,
        error: { code: "42501", message: secret },
      }),
    },
  );
  const route = loadModule(
    `app/api/admin/${path}/route.ts`,
    signedInMocks(database, account),
  );
  const parameter = path.match(/\[(\w+)\]/)?.[1];
  const response = await route[method](
    memberRequest(method, { userId: member, body: changes[name], ...options }),
    { params: Promise.resolve(parameter ? { [parameter]: id } : {}) },
  );
  const text = await response.text();
  assert.doesNotMatch(text, new RegExp(secret), name);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  return { status: response.status, code: JSON.parse(text).code, database };
}

test("this test knows every address of the administration", () => {
  assert.deepEqual(
    requests.map(({ name }) => name).sort(),
    [...shown, ...Object.keys(changes)].sort(),
  );
});

test("the administration is closed to everybody else", async (t) => {
  t.mock.method(console, "error", () => {});
  for (const request of requests) {
    const { name } = request;
    const visitor = await ask(request, { userId: "" });
    assert.deepEqual(
      [visitor.status, visitor.code],
      [401, "login_required"],
      name,
    );
    assert.deepEqual(visitor.database.rpcs, [], name);
    // An account can call itself whatever it likes in what it may change.
    const stranger = await ask(
      request,
      {},
      {
        user_metadata: { bluedeck_admin: true, role: "administrator" },
      },
    );
    assert.deepEqual(
      [stranger.status, stranger.code],
      [403, "administrator_only"],
      name,
    );
    assert.deepEqual(stranger.database.writes, [], name);
  }
});

test("another website cannot use the sign-in of an administrator", async () => {
  const byTable = Object.keys(changes).filter((name) =>
    /^(blog|contact-messages|mail-service)/.test(name),
  );
  for (const request of requests) {
    if (!byTable.includes(request.name)) continue;
    const { status, code, database } = await ask(
      request,
      { origin: "https://bluedeck.example" },
      { app_metadata: { bluedeck_admin: true } },
    );
    assert.deepEqual([status, code], [403, "invalid_request"], request.name);
    assert.deepEqual([database.writes, database.rpcs], [[], []]);
  }
});
