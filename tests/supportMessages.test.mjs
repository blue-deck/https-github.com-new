import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { pageExists } from "./helpers/pages.mjs";

const admin = "11111111-1111-4111-8111-111111111111";
const id = (number) => `33333333-3333-4333-8333-${`${number}`.padStart(12, 0)}`;
const stored = (number, status = "unread", more = {}) => ({
  id: id(number),
  name: `Sender ${number}`,
  email: "sender@example.com",
  topic: "general",
  message: "Private message",
  language: "en",
  status,
  created_at: "2026-09-27T11:00:00Z",
  ...more,
});

/** The addresses for support messages, on a database with these messages. */
function office(messages, options) {
  const database = fakeDatabase({ contact_messages: messages }, options);
  const route = (path) =>
    loadModule(
      `app/api/admin/contact-messages/${path}route.ts`,
      signedInMocks(database, { app_metadata: { bluedeck_admin: true } }),
    );
  const read = async (response) => ({
    status: response.status,
    ...(await response.json()),
  });
  return {
    list: async (query = "") =>
      read(await route("").GET(memberRequest("GET", { userId: admin, query }))),
    change: async (messageId, body) =>
      read(
        await route("[messageId]/").PATCH(
          memberRequest("PATCH", { userId: admin, body }),
          { params: Promise.resolve({ messageId }) },
        ),
      ),
    writes: database.writes,
  };
}

test("the inbox and the archive are read apart, and more on demand", async () => {
  const { list } = office([
    stored(1),
    stored(2, "read", { topic: "account", language: "tr" }),
    stored(3, "archived"),
  ]);
  const inbox = await list();
  assert.deepEqual(inbox.messages[0], {
    id: id(1),
    name: "Sender 1",
    email: "sender@example.com",
    topic: "general",
    text: "Private message",
    language: "en",
    sentAt: "2026-09-27T11:00:00Z",
    fresh: true,
  });
  assert.deepEqual(
    inbox.messages.map(({ fresh }) => fresh),
    [true, false],
  );
  assert.equal(inbox.more, false);
  const archive = await list("?archived=1");
  assert.deepEqual(
    archive.messages.map((message) => message.id),
    [id(3)],
  );

  const many = office(
    Array.from({ length: 120 }, (_, number) => stored(number)),
  );
  for (const [query, length, more] of [
    ["", 50, true],
    ["?count=100", 100, true],
    ["?count=150", 120, false],
    // What nobody can mean is the usual number.
    ["?count=-4", 50, true],
    ["?count=all", 50, true],
    ["?count=1e9", 120, false],
  ]) {
    const answer = await many.list(query);
    assert.deepEqual(
      [answer.messages.length, answer.more],
      [length, more],
      query,
    );
  }
});

test("a message is read, put away and taken out again", async () => {
  const messages = [stored(1), stored(2)];
  const { change, writes } = office(messages);
  const now = () => messages.map(({ status }) => status);

  assert.equal((await change(id(1), { action: "read" })).ok, true);
  assert.deepEqual(now(), ["read", "unread"]);
  await change(id(1), { action: "archive" });
  assert.deepEqual(now(), ["archived", "unread"]);
  // Somebody else still had it open: it stays in the archive.
  await change(id(1), { action: "read" });
  assert.deepEqual(now(), ["archived", "unread"]);
  await change(id(1), { action: "restore" });
  assert.deepEqual(now(), ["read", "unread"]);
  // Nothing but the state can be changed.
  for (const { values } of writes) {
    assert.deepEqual(Object.keys(values), ["status"]);
  }

  writes.length = 0;
  for (const [messageId, body] of [
    [id(1), { action: "delete" }],
    [id(1), { status: "archived" }],
    ["1),status.eq.unread", { action: "read" }],
  ]) {
    const refusal = await change(messageId, body);
    assert.deepEqual([refusal.status, writes], [400, []]);
  }
});

test("a failure never repeats what somebody wrote", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const broken = office([stored(1)], {
    fail: { contact_messages: "XX000 Private message" },
  });
  for (const answer of [
    await broken.list(),
    await broken.change(id(1), { action: "read" }),
  ]) {
    assert.equal(answer.status, 500);
    assert.doesNotMatch(JSON.stringify(answer), /Private|XX000/);
  }
  assert.equal(log.mock.callCount(), 2);
  for (const { arguments: words } of log.mock.calls) {
    assert.doesNotMatch(JSON.stringify(words), /"message"/);
  }
});

const address = "/api/admin/contact-messages?count=50";
const path = "app/[lang]/admin/contact-messages/SupportMessagesPage.tsx";
const message = (number, more = {}) => ({
  id: id(number),
  name: "Selin Acar",
  email: "selin+yacht@example.com",
  topic: "account",
  text: "Merhaba,\n\nşifremi değiştiremiyorum.",
  language: "tr",
  sentAt: new Date().toISOString(),
  fresh: false,
  ...more,
});

test("the page shows what came in, for administrators only", () => {
  const page = (answer, language = "tr") => {
    const html = drawing({
      language,
      account: signedIn("owner", {}, { isAdmin: true }),
      answers: { [address]: answer },
    }).draw(path, "SupportMessagesPage");
    return { text: readable(html), actions: buttons(html), html };
  };
  const { MemberApiError } = drawing();

  const some = page({
    messages: [message(1, { fresh: true }), message(2, { name: "Tom" })],
    more: true,
  });
  assert.match(some.text, /Selin Acar Hesabım · Bugün \d\d:\d\d Yeni/);
  assert.match(some.text, /Tom Hesabım · Bugün \d\d:\d\d(?! Yeni)/);
  assert.equal(some.actions.at(-1), "Daha eski mesajlar");
  assert.match(page({ messages: [], more: false }).text, /Mesaj yok/);

  const denied = page(new MemberApiError("No", 403, "administrator_only"));
  assert.match(denied.text, /Bu sayfa BlueDeck yöneticileri içindir$/);
  assert.deepEqual(denied.actions, []);
  const failed = page(new MemberApiError("No", 503, ""), "en");
  assert.deepEqual(failed.actions, ["Inbox", "Archive", "Try again"]);
});

test("the administration says how much waits where", () => {
  const page = (overview) => {
    const html = drawing({
      language: "tr",
      account: signedIn("owner", {}, { isAdmin: true }),
      answers: { "/api/admin/overview": overview },
    }).draw("app/[lang]/admin/AdministrationPage.tsx", "AdministrationPage");
    return Object.fromEntries(links(html).map(([text, href]) => [href, text]));
  };
  const busy = page({ reports: 2, messages: 3, siteErrors: 4 });
  assert.match(busy["/admin/reports"], / 2 açık$/);
  assert.match(busy["/admin/contact-messages"], / 3 yeni$/);
  assert.match(busy["/admin/site-errors"], / 4$/);
  const quiet = page({ reports: 0, messages: 0, siteErrors: 0 });
  for (const [href, text] of Object.entries(quiet)) {
    assert.doesNotMatch(text, /\d/, href);
    assert.ok(pageExists(href), href);
  }
});

/** The page in use, with these messages. */
function desk(messages, refused) {
  const { react, show } = stage();
  const sent = [];
  const said = [];
  const renewed = [];
  const asked = [];
  const answers = {};
  const { SupportMessagesPage } = loadModule(path, {
    react,
    "next/link": { __esModule: true, default: "a", useLinkStatus() {} },
    "app/lib/supabase.ts": { supabase: {} },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "tr" }),
    },
    "app/lib/feedback.ts": {
      notify: {
        success: (text) => said.push(text),
        error: (text) => said.push(`! ${text}`),
      },
    },
    "app/lib/memberApi.ts": {
      memberApi: async (to, { method, body }) => {
        sent.push([method, to, body]);
        if (refused) throw refused;
      },
      memberApiMessage: (error) => error.message,
      refreshMemberData: (...addresses) => renewed.push(...addresses),
      useMemberData: (from) => {
        if (asked.at(-1) !== from) asked.push(from);
        return { data: (answers[from] ??= { messages, more: true }) };
      },
    },
  });
  const page = show(() => SupportMessagesPage());
  const part = (name, shown = page) =>
    partsOf(shown.now).filter(({ type }) => type.name === name);
  return { part, show, sent, said, renewed, asked };
}

test("opening a message is reading it, and it can be answered", async () => {
  const { part, show, sent, said, renewed } = desk([
    message(1, { fresh: true }),
    message(2),
  ]);
  assert.equal(part("MessageDialog").length, 0);
  part("Row")[0].props.onClick();
  assert.deepEqual(sent, [
    ["PATCH", `/api/admin/contact-messages/${id(1)}`, { action: "read" }],
  ]);
  await new Promise(setImmediate);
  // The number in the administration changes along.
  assert.deepEqual(renewed, [
    "/api/admin/contact-messages",
    "/api/admin/overview",
  ]);

  const [dialog] = part("MessageDialog");
  const open = show(() => dialog.type(dialog.props));
  const [{ props }] = part("Dialog", open);
  const [answer] = partsOf(props.footer).filter(({ props }) => props.href);
  assert.equal(
    answer.props.href,
    // In the language the message was written in.
    `mailto:selin%2Byacht@example.com?subject=${encodeURIComponent("BlueDeck’e yazdığınız mesaj")}`,
  );
  assert.equal(part("WrittenText", open)[0].props.children, message(1).text);

  const [move] = partsOf(props.footer).filter(({ props }) => props.onClick);
  move.props.onClick();
  await new Promise(setImmediate);
  assert.deepEqual(sent.at(-1)[2], { action: "archive" });
  assert.deepEqual(said, ["Mesaj arşive taşındı."]);
  assert.equal(part("MessageDialog").length, 0);

  // It is read already, so there is nothing to say.
  sent.length = 0;
  part("Row")[1].props.onClick();
  assert.equal(part("MessageDialog").length, 1);
  assert.deepEqual(sent, []);
});

test("a message that could not be put away stays open", async () => {
  const { part, show, said } = desk([message(1)], new Error("Not now."));
  part("Row")[0].props.onClick();
  const [dialog] = part("MessageDialog");
  const open = show(() => dialog.type(dialog.props));
  const move = () =>
    partsOf(part("Dialog", open)[0].props.footer).find(
      ({ props }) => props.onClick,
    ).props;
  move().onClick();
  assert.equal(move().pending, true);
  await new Promise(setImmediate);
  assert.equal(move().pending, false);
  assert.deepEqual(said, ["! Not now."]);
  assert.equal(part("MessageDialog").length, 1);
});

test("older messages and the archive are asked for when somebody wants them", () => {
  const { part, asked } = desk([message(1)]);
  assert.deepEqual(asked, ["/api/admin/contact-messages?count=50"]);
  part("Button").at(-1).props.onClick();
  assert.equal(asked.at(-1), "/api/admin/contact-messages?count=100");
  part("Segments")[0].props.onChange("archive");
  // The archive begins with its latest ones again.
  assert.equal(asked.at(-1), "/api/admin/contact-messages?count=50&archived=1");
  part("Row")[0].props.onClick();
  assert.equal(part("MessageDialog")[0].props.archived, true);
});
