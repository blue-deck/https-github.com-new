import assert from "node:assert/strict";
import test from "node:test";
import { elif, mert, openDevice, settle } from "./helpers/device.mjs";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { withNewest, withOlder, withSent } = loadModule("app/lib/messages.ts");

const id = "20000000-0000-4000-8000-00000000000a";
const jobId = "50000000-0000-4000-8000-000000000001";
const applicationId = "60000000-0000-4000-8000-000000000001";
const address = `/api/messages/${id}`;

const message = (number, change = {}) => ({
  id: number,
  mine: false,
  text: `Message ${number}`,
  at: new Date(Date.now() - 60_000).toISOString(),
  ...change,
});
const messages = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, index) => message(from + index));
const numbers = (shown) => shown.messages.map((entry) => entry.id);
const daysAgo = (days) => {
  const day = new Date();
  day.setDate(day.getDate() - days);
  day.setHours(12, 0, 0, 0);
  return day.toISOString();
};

test("the newest messages join the older ones that were already loaded", () => {
  const shown = { messages: messages(1, 60), more: false };
  const next = withNewest(shown, { messages: messages(31, 62), more: true });
  assert.deepEqual(numbers(next), numbers({ messages: messages(1, 62) }));
  // The beginning is on the screen, so there is nothing older to offer.
  assert.equal(next.more, false);
});

test("messages that would leave a gap are loaded again when asked for", () => {
  const shown = { messages: messages(1, 60), more: false };
  const next = withNewest(shown, { messages: messages(101, 150), more: true });
  assert.equal(numbers(next)[0], 101);
  assert.equal(next.more, true);
});

test("a conversation that was deleted on another device is empty here too", () => {
  const shown = { messages: messages(1, 60), more: true };
  assert.deepEqual(withNewest(shown, { messages: [], more: false }), {
    messages: [],
    more: false,
  });
  // Written again since then.
  const fresh = withNewest(shown, { messages: messages(61, 61), more: false });
  assert.deepEqual([numbers(fresh), fresh.more], [[61], false]);
});

test("older messages come in above, each one once", () => {
  const shown = { messages: messages(51, 100), more: true };
  const next = withOlder(shown, { messages: messages(2, 51), more: true });
  assert.deepEqual(numbers(next), numbers({ messages: messages(2, 100) }));
  assert.equal(next.more, true);
  assert.equal(
    withOlder(next, { messages: [message(1)], more: false }).more,
    false,
  );
});

test("a message that was just sent appears once", () => {
  const conversation = { messages: messages(1, 2), more: false };
  const sent = withSent(conversation, message(3, { mine: true }));
  assert.deepEqual(numbers(sent), [1, 2, 3]);
  // The list was refreshed before the answer to the message arrived.
  assert.equal(withSent(sent, message(3)), sent);
});

const job = (change) => ({
  kind: "job",
  id: jobId,
  title: "Deckhand",
  number: "31079",
  applicationId: null,
  ...change,
});
const yacht = (own) => ({ kind: "yacht", id: jobId, name: "M/Y Aurora", own });

function list(answer, language = "en") {
  const made = drawing({
    language,
    account: signedIn("captain"),
    answers: { "/api/messages?show=30": answer },
  });
  return made.draw("app/[lang]/messages/Messages.tsx", "Messages");
}

test("the list names the person, the matter and what is new", () => {
  const entry = {
    id,
    name: "Mert Işık",
    about: job(),
    text: "When can we talk?",
    mine: false,
    at: daysAgo(1),
    unread: 2,
  };
  const html = list(
    {
      conversations: [
        entry,
        {
          ...entry,
          id: jobId,
          name: "",
          about: yacht(true),
          mine: true,
          unread: 0,
        },
      ],
      more: true,
    },
    "tr",
  );
  const text = readable(html);
  assert.match(text, /Mert Işık When can we talk\? Gemici #31079 Dün 2 yeni/);
  assert.match(text, /BlueDeck üyesi Siz: When can we talk\? M\/Y Aurora Dün/);
  assert.equal(text.match(/yeni/g).length, 1);
  assert.deepEqual(
    links(html).map(([, target]) => target),
    ["/dashboard", `/messages/${id}`, `/messages/${jobId}`],
  );
  assert.deepEqual(buttons(html), ["Daha fazla göster"]);
});

test("the list says which conversation has a message that was not sent", () => {
  const entry = {
    id,
    name: "Mert Işık",
    about: job(),
    text: "When can we talk?",
    mine: false,
    at: daysAgo(1),
    unread: 0,
  };
  const { draw } = drawing({
    language: "tr",
    account: signedIn("captain"),
    answers: {
      "/api/messages?show=30": {
        conversations: [entry, { ...entry, id: jobId, name: "Elif Kaya" }],
        more: false,
      },
    },
    mocks: {
      "app/[lang]/messages/outbox.ts": {
        useOutgoingMessages: (conversation) =>
          conversation === id
            ? [
                { text: "On its way", problem: "" },
                { text: "Tomorrow at nine", problem: "No connection" },
              ]
            : [],
      },
    },
  });
  const text = readable(draw("app/[lang]/messages/Messages.tsx", "Messages"));
  assert.match(text, /Mert Işık Gönderilmedi: Tomorrow at nine Gemici/);
  assert.match(text, /Elif Kaya When can we talk\? Gemici/);
});

test("an empty list says how a conversation begins", () => {
  const html = list({ conversations: [], more: false });
  assert.match(readable(html), /No messages yet .* application, an invitation/);
  assert.deepEqual(buttons(html), []);
});

function conversation(change = {}, language = "en") {
  const made = drawing({
    language,
    account: signedIn("captain"),
    answers: {
      [address]: {
        name: "Mert Işık",
        about: job({ applicationId }),
        state: "open",
        blockId: null,
        messages: [
          message(1, { at: daysAgo(1), text: "<b>Hello</b>" }),
          message(2, { mine: true, text: "Good morning" }),
          message(3, { text: "See you\nat the marina" }),
        ],
        more: false,
        ...change,
      },
    },
  });
  return made.draw("app/[lang]/messages/ConversationPage.tsx", "ConversationPage", {
    id,
  });
}

test("a conversation reads from its beginning to the field below", () => {
  const html = conversation();
  const text = readable(html);
  assert.match(html, /<h1>Mert Işık<\/h1>/);
  assert.match(text, /begins here\. Never send money, passwords/);
  assert.match(text, /Yesterday Mert Işık: .* Today You: Good morning/);
  // Whatever somebody writes stays text.
  assert.match(html, /&lt;b&gt;Hello&lt;\/b&gt;/);
  assert.match(html, /<textarea[^>]*maxLength="2000"/i);
  assert.ok(
    links(html).some(
      ([label, target]) =>
        label === "Deckhand #31079" &&
        target === `/hiring/jobs/${jobId}/applications/${applicationId}`,
    ),
  );
  // Nothing to send yet.
  assert.match(html, /<button[^>]*disabled=""[^>]*aria-label="Send"/);
});

test("only what the member may open is a link", () => {
  const about = (occasion) =>
    links(conversation({ about: occasion })).map(([, target]) => target);
  assert.deepEqual(about(job()), ["/messages"]);
  assert.deepEqual(about(yacht(false)), ["/messages"]);
  assert.deepEqual(about(yacht(true)), ["/messages", `/yachts/${jobId}/crew`]);
  assert.deepEqual(about(null), ["/messages"]);
});

test("older messages are offered while there are some", () => {
  const html = conversation({ more: true }, "tr");
  assert.ok(buttons(html).includes("Eski mesajları göster"));
  assert.doesNotMatch(readable(html), /burada başlıyor/);
});

test("one button sends everything that waits again", () => {
  const offline =
    "BlueDeck could not be reached. Check your connection and try again.";
  const refusal = "Some words are not allowed on BlueDeck. Please change them.";
  const outgoing = (key, problem = "", refused = false) => ({
    key,
    text: `Message ${key}`,
    problem,
    refused,
  });
  const draw = (...waiting) =>
    drawing({ account: signedIn("crew") }).draw(
      "app/[lang]/messages/MessageList.tsx",
      "MessageList",
      {
        name: "Mert Işık",
        messages: [],
        outgoing: waiting,
        more: false,
        older: "",
        onLoadOlder() {},
        onSendAgain() {},
        onEdit() {},
      },
    );
  const html = draw(
    outgoing("1", offline),
    outgoing("2", refusal, true),
    outgoing("3", offline),
  );
  assert.deepEqual(
    buttons(html).filter(Boolean),
    ["Edit", "Edit", "Try again", "Edit"],
    readable(html),
  );
  assert.equal(readable(html).match(/could not be reached/g).length, 1);
  assert.equal(readable(html).match(/Not sent\./g).length, 3);
  // Trying again does not help when BlueDeck said no.
  const refused = draw(outgoing("1", refusal, true));
  assert.deepEqual(buttons(refused).filter(Boolean), ["Edit"]);
  assert.match(readable(refused), /words are not allowed/);
  assert.match(readable(draw(outgoing("1"))), /Sending…/);
});

test("a closed conversation can be read, and only an own block is named", () => {
  const blocked = conversation({ state: "blocked", blockId: jobId });
  assert.match(readable(blocked), /You blocked this person/);
  assert.ok(buttons(blocked).includes("Remove block"));
  const unavailable = conversation({ state: "unavailable" });
  assert.match(readable(unavailable), /cannot write to this person/);
  assert.doesNotMatch(readable(unavailable), /block/i);
  for (const html of [blocked, unavailable]) {
    assert.match(readable(html), /Good morning/);
    assert.doesNotMatch(html, /<textarea/);
  }
});

test("a conversation of somebody else is not found", () => {
  const made = drawing({ account: signedIn("crew") });
  const draw = (error) =>
    readable(
      drawing({
        language: "tr",
        account: signedIn("crew"),
        answers: { [address]: error },
      }).draw("app/[lang]/messages/ConversationPage.tsx", "ConversationPage", { id }),
    );
  const missing = draw(new made.MemberApiError("Gone", 404, "not_found"));
  assert.match(missing, /Bu mesajlaşma bulunamadı/);
  const failed = draw(
    new made.MemberApiError(
      "BlueDeck could not be reached. Check your connection and try again.",
      0,
      "offline",
    ),
  );
  assert.match(failed, /BlueDeck’e ulaşılamadı/);
  assert.match(failed, /dene/);
});

/** The outbox of the messages page, with a server that answers on demand. */
function outbox() {
  const requests = [];
  const written = [];
  const refreshed = [];
  const nobody = {
    "app/lib/supabase.ts": {
      supabase: {},
      readPersistedSupabaseBrowserSession: () => ({ userId: "" }),
    },
  };
  const memberApi = loadModule("app/lib/memberApi.ts", nobody);
  const box = loadModule("app/[lang]/messages/outbox.ts", {
    ...nobody,
    react: {
      // Reads the store the way a component would.
      useSyncExternalStore: (_subscribe, read) => read(),
    },
    "app/lib/memberApi.ts": {
      ...memberApi,
      memberApi: (target, { body }) =>
        new Promise((resolve, reject) =>
          requests.push({ target, body, resolve, reject }),
        ),
      changeMemberData: (target, update) =>
        written.push([target, update({ messages: [], more: false }).messages]),
      refreshMemberData: (target) => refreshed.push(target),
    },
  });
  const read = box.useOutgoingMessages;
  return {
    ...box,
    MemberApiError: memberApi.MemberApiError,
    requests,
    written,
    refreshed,
    waiting: () =>
      read(id).map(({ text, problem, refused }) => [text, problem, refused]),
    first: () => read(id)[0],
    settle: () => new Promise((resolve) => setImmediate(resolve)),
  };
}

test("messages leave one after the other, in the order they were written", async () => {
  const box = outbox();
  box.sendMessage(id, "First");
  box.sendMessage(id, "Second");
  await box.settle();
  assert.equal(box.requests.length, 1);
  assert.equal(box.requests[0].body.text, "First");
  assert.deepEqual(box.waiting(), [
    ["First", "", false],
    ["Second", "", false],
  ]);

  box.requests[0].resolve({ message: message(9, { mine: true }) });
  await box.settle();
  assert.deepEqual(box.waiting(), [["Second", "", false]]);
  assert.deepEqual(
    box.written.map(([target, shown]) => [
      target,
      numbers({ messages: shown }),
    ]),
    [[address, [9]]],
  );
  assert.equal(box.requests[1].body.text, "Second");
  assert.notEqual(box.requests[0].body.key, box.requests[1].body.key);
});

test("a message that did not arrive waits and is never sent twice", async () => {
  const box = outbox();
  box.sendMessage(id, "On my way");
  await box.settle();
  box.requests[0].reject(new box.MemberApiError("No connection", 0, "offline"));
  await box.settle();
  assert.deepEqual(box.waiting(), [["On my way", "No connection", false]]);
  // Perhaps it did arrive: the conversation is looked at again.
  assert.deepEqual(box.refreshed, [address]);

  box.sendAgain(id);
  await box.settle();
  box.requests[1].reject(new box.MemberApiError("Too fast", 429, "too_many"));
  await box.settle();
  assert.deepEqual(box.waiting(), [["On my way", "Too fast", false]]);

  box.sendAgain(id);
  await box.settle();
  // The same key: if the first one did arrive, this is no second message.
  assert.equal(
    new Set(box.requests.map((request) => request.body.key)).size,
    1,
  );
  box.requests[2].reject(
    new box.MemberApiError("Some words are not allowed", 400, "refused_words"),
  );
  await box.settle();
  assert.deepEqual(box.waiting(), [
    ["On my way", "Some words are not allowed", true],
  ]);
  box.takeBack(id, box.first());
  assert.deepEqual(box.waiting(), []);
});

test("a message that fails holds up what was written after it", async () => {
  const box = outbox();
  const lost = () => new box.MemberApiError("No connection", 0, "offline");
  box.sendMessage(id, "First");
  box.sendMessage(id, "Second");
  await box.settle();
  box.requests[0].reject(lost());
  await box.settle();
  assert.equal(box.requests.length, 1);
  assert.deepEqual(box.waiting(), [
    ["First", "No connection", false],
    ["Second", "No connection", false],
  ]);

  // The next one shows that the connection is back, and none overtakes.
  box.sendMessage(id, "Third");
  for (const [index, text] of ["First", "Second", "Third"].entries()) {
    await box.settle();
    assert.equal(box.requests.length, index + 2);
    assert.equal(box.requests[index + 1].body.text, text);
    box.requests[index + 1].resolve({
      message: message(index + 1, { mine: true }),
    });
  }
  await box.settle();
  assert.deepEqual(box.waiting(), []);
});

test("a refused message does not stop the others", async () => {
  const box = outbox();
  box.sendMessage(id, "Bad words");
  box.sendMessage(id, "Good words");
  await box.settle();
  box.requests[0].reject(
    new box.MemberApiError("Not allowed", 400, "refused_words"),
  );
  await box.settle();
  assert.equal(box.requests[1].body.text, "Good words");
  box.requests[1].resolve({ message: message(1, { mine: true }) });
  await box.settle();
  assert.deepEqual(box.waiting(), [["Bad words", "Not allowed", true]]);
  // Trying again is for what can still arrive.
  box.sendAgain(id);
  await box.settle();
  assert.equal(box.requests.length, 2);
});

test("a message whose answer got lost is not offered again once it is there", async () => {
  const box = outbox();
  box.sendMessage(id, "Hello");
  await box.settle();
  box.requests[0].reject(new box.MemberApiError("Lost", 0, "offline"));
  await box.settle();
  const { key } = box.requests[0].body;
  box.noteArrived(id, [message(1), message(2, { mine: true, key: "other" })]);
  assert.equal(box.waiting().length, 1);
  box.noteArrived(id, [message(1), message(2, { mine: true, key })]);
  assert.deepEqual(box.waiting(), []);
});

test("what somebody was writing is still there when they come back", () => {
  const box = outbox();
  box.keepDraft(id, "Tomorrow at");
  assert.equal(box.draftOf(id), "Tomorrow at");
  assert.equal(box.draftOf(jobId), "");
  box.keepDraft(id, "");
  assert.equal(box.draftOf(id), "");
});

/** A member's own phone or computer with BlueDeck open. */
function ownDevice(t, given) {
  const device = openDevice(t, {
    offline: true,
    answer: (_address, { body }) => {
      const { text, key } = JSON.parse(body);
      const sent = message(9, { mine: true, text, key });
      return Response.json({ ok: true, message: sent });
    },
    ...given,
  });
  const kept = () =>
    Object.keys(device.storage).filter((name) => name.includes("unsent"));
  /** BlueDeck is opened (again); the memory of the visit before is gone. */
  const visit = () => {
    const box = device.open("app/[lang]/messages/outbox.ts");
    const shown = box.show(() => box.useOutgoingMessages(id));
    const waiting = () =>
      shown.now.map(({ text, problem }) => [text, Boolean(problem)]);
    return { ...box, shown, waiting };
  };
  return { device, kept, visit };
}

test("what was not sent is still there when BlueDeck opens anew", async (t) => {
  const { device, kept, visit } = ownDevice(t);
  const before = visit();
  before.sendMessage(id, "First");
  before.sendMessage(id, "Second");
  before.keepDraft(id, "And then");
  await settle();
  const both = [
    ["First", true],
    ["Second", true],
  ];
  assert.deepEqual(before.waiting(), both);
  const keys = before.shown.now.map(({ key }) => key);

  const after = visit();
  assert.deepEqual(after.waiting(), both);
  assert.equal(after.draftOf(id), "And then");

  // As soon as there is a connection they leave, in their order.
  const sent = [];
  const { answer } = device;
  device.answer = (address, options) => {
    sent.push(JSON.parse(options.body));
    return answer(address, options);
  };
  device.offline = false;
  after.resumeSending();
  await settle();
  assert.deepEqual(
    sent.map(({ text, key }) => [text, key]),
    [
      ["First", keys[0]],
      ["Second", keys[1]],
    ],
  );
  assert.deepEqual(after.waiting(), []);
  assert.equal(kept().length, 1, "only the draft is left");
  after.keepDraft(id, "");
  assert.deepEqual(kept(), []);
});

test("a message of the day before is not sent without its writer", async (t) => {
  const { device, visit } = ownDevice(t);
  const before = visit();
  before.sendMessage(id, "I can come at once");
  await settle();
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 25 * 60 * 60 * 1_000);
  device.offline = false;
  device.requests.length = 0;
  const after = visit();
  after.resumeSending();
  await settle();
  assert.deepEqual(device.requests, []);
  assert.deepEqual(after.waiting(), [["I can come at once", true]]);
  after.sendAgain(id);
  await settle();
  assert.deepEqual(after.waiting(), []);
});

test("a message that was on its way when BlueDeck closed goes again", async (t) => {
  const { device, visit } = ownDevice(t, {
    offline: false,
    answer: () => new Promise(() => {}),
  });
  visit().sendMessage(id, "Hello");
  await settle();
  const after = visit();
  assert.deepEqual(after.waiting(), [["Hello", false]]);
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 25 * 60 * 60 * 1_000);
  // Much later nobody believes that it is still on its way.
  assert.deepEqual(visit().waiting(), [["Hello", true]]);
  assert.equal(device.requests.length, 1);
});

test("nothing that was written stays on a shared computer", async (t) => {
  const { kept, visit } = ownDevice(t, { own: false });
  const before = visit();
  before.sendMessage(id, "Hello");
  before.keepDraft(id, "And then");
  await settle();
  assert.deepEqual(before.waiting(), [["Hello", true]]);
  assert.deepEqual(kept(), []);
  assert.deepEqual(visit().waiting(), []);
});

test("what was written goes with its writer", async (t) => {
  const { device, kept, visit } = ownDevice(t);
  const before = visit();
  before.sendMessage(id, "Hello");
  before.keepDraft(id, "And then");
  await settle();
  const { tidyUnsent } = device.open("app/[lang]/messages/unsent.ts");
  tidyUnsent(mert);
  assert.equal(kept().length, 2);

  // Somebody else signs in on this device.
  device.signIn(elif);
  const other = visit();
  assert.deepEqual(other.waiting(), []);
  assert.equal(other.draftOf(id), "");
  tidyUnsent(elif);
  assert.deepEqual(kept(), []);
});

test("two windows know the same about what was not sent", async (t) => {
  const { device, kept, visit } = ownDevice(t);
  const one = visit();
  const other = visit();
  one.sendMessage(id, "Hello");
  await settle();
  device.tell("storage", { key: kept()[0] });
  assert.deepEqual(other.waiting(), [["Hello", true]]);

  other.takeBack(id, other.shown.now[0]);
  device.tell("storage", { key: "bluedeck.language" });
  assert.deepEqual(one.waiting(), [["Hello", true]]);
  device.tell("storage", { key: "bluedeck.unsent.x" });
  assert.deepEqual(one.waiting(), []);
});

test("a deleted conversation leaves nothing behind", async (t) => {
  const { device, kept, visit } = ownDevice(t);
  const box = visit();
  box.sendMessage(id, "Hello");
  box.keepDraft(id, "And then");
  await settle();
  box.forgetUnsent(id);
  assert.deepEqual(box.waiting(), []);
  assert.equal(box.draftOf(id), "");
  assert.deepEqual(kept(), []);

  // Something that cannot be read any more does no harm.
  device.storage.setItem(`bluedeck.unsent.${mert}.${id}.key`, "{");
  assert.deepEqual(visit().waiting(), []);
});
