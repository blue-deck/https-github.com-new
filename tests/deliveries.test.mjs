import assert from "node:assert/strict";
import test from "node:test";
import { fakeDatabase, loadModule } from "./helpers/loadModule.mjs";

const { createWebPushKeys } = loadModule("app/lib/webPushServer.ts");
const pair = createWebPushKeys();
const keys = { ...pair, mailKey: "xkeysib-of-these-tests" };
const phone = createWebPushKeys();
const wakeKey = "0123456789abcdef".repeat(4);
const minute = () => Date.now() + 60_000;
const quiet = (t) => t.mock.method(console, "error", () => {});

const notification = {
  kind: "crew_left",
  subject: "s1",
  facts: { name: "Mert Işık", yacht: "M/Y <Deniz>" },
  link: "/yachts/1/crew",
};
const conversation = {
  id: "c1",
  name: "Kaan Demir",
  count: 2,
  text: "Yarın 09:00",
};
const nothing = {
  userId: "u1",
  device: null,
  email: null,
  language: "tr",
  unread: null,
  notification: null,
  conversation: null,
  invitation: null,
};
const toDevice = (id, more) => ({
  ...nothing,
  id,
  unread: 3,
  device: {
    id: `d${id}`,
    address: `https://fcm.googleapis.com/fcm/send/${id}`,
    secrets: { p256dh: phone.publicKey, auth: "BTBZMqHH6r4Tts7J_aSIgg" },
  },
  ...more,
});
const toAddress = (id, email, more) => ({ ...nothing, id, email, ...more });

/** The delivery with a database and an outside world of our own. */
function office({ rounds = [], answer = () => 201, onRpc, mocks } = {}) {
  const waiting = [...rounds];
  const sent = [];
  const database = fakeDatabase(
    {},
    {
      onRpc: (name, args) => {
        const own = onRpc?.(name, args);
        if (own) return own;
        if (name === "bluedeck_take_deliveries") {
          return { data: waiting.shift() || [], error: null };
        }
        return {
          data: name === "bluedeck_read_delivery_keys" ? keys : null,
          error: null,
        };
      },
    },
  );
  const later = [];
  const parts = {
    "next/server": {
      NextResponse: Response,
      after: (work) => later.push(work),
    },
    ...mocks,
  };
  const fetch = async (address, options) => {
    sent.push({ address: String(address), ...options });
    const status = answer(String(address), options);
    if (status instanceof Error) throw status;
    return new Response(null, { status });
  };
  return {
    database,
    later,
    sent,
    parts,
    fetch,
    calls: (name) =>
      database.rpcs
        .filter((call) => call.name === name)
        .map(({ args }) => args),
    ...loadModule("app/lib/deliveriesServer.ts", parts),
  };
}

test("every device and address is told once, and what worked is crossed off", async (t) => {
  quiet(t);
  const post = office({
    rounds: [
      [
        toDevice(1, { notification }),
        toDevice(2, { conversation }),
        toDevice(3, { notification }),
        toDevice(4, { notification }),
        toAddress(5, "one@example.invalid", { notification }),
        toAddress(6, "one@example.invalid", { conversation }),
        toAddress(7, "two@example.invalid", { notification }),
        // Read while it was being handed over.
        toDevice(8),
      ],
    ],
    answer: (address, { body }) =>
      address.endsWith("/3")
        ? 410
        : address.endsWith("/4") || String(body).includes("two@")
          ? 503
          : 201,
  });
  t.mock.method(globalThis, "fetch", post.fetch);
  const counts = await post.deliverWaiting(post.database, minute());

  assert.deepEqual(counts, { delivered: 5, waiting: 3 });
  const [finished] = post.calls("bluedeck_finish_deliveries");
  assert.deepEqual([...finished.p_delivered].sort(), [1, 2, 5, 6, 8]);
  assert.deepEqual(finished.p_lost_devices, ["d3"]);

  const mails = post.sent
    .filter(({ address }) => address.includes("brevo"))
    .map(({ body }) => JSON.parse(body));
  // Everything that waits for a person comes in one email.
  assert.equal(mails.length, 2);
  const [one] = mails;
  assert.equal(one.subject, "BlueDeck'te 2 yeni bildiriminiz var");
  assert.match(one.textContent, /Kaan Demir size yazdı\n2 yeni mesaj/);
  // The page learns from the mark that this has been read.
  const link = "https://www.bluedeck.app/messages/c1#news";
  assert.ok(one.textContent.includes(`${link}\n`));
  assert.ok(one.htmlContent.includes(`href="${link}"`));
  assert.doesNotMatch(one.htmlContent + one.textContent, /09:00/);
  assert.match(one.htmlContent, /M\/Y &lt;Deniz&gt;/);
});

test("the app on an iPhone hears through Apple, on one line for all", async (t) => {
  quiet(t);
  const sent = [];
  let closed = 0;
  const results = { a: "sent", b: "gone", c: "later" };
  const iPhone = (id, name) =>
    toDevice(id, {
      language: "en",
      notification,
      device: {
        id: `d${id}`,
        address: `https://api.push.apple.com/3/device/${name.repeat(64)}`,
        secrets: { p256dh: phone.publicKey, auth: "BTBZMqHH6r4Tts7J_aSIgg" },
      },
    });
  const post = office({
    rounds: [
      [
        iPhone(1, "a"),
        iPhone(2, "b"),
        iPhone(3, "c"),
        toDevice(4, { notification }),
      ],
    ],
    mocks: {
      "app/lib/applePushServer.ts": {
        ...loadModule("app/lib/applePushServer.ts"),
        openAppleLine: () => ({
          async send({ endpoint, p256dh }, news, language) {
            assert.equal(p256dh, phone.publicKey);
            sent.push([news.title, news.link, news.unread, language]);
            return results[endpoint.at(-1)];
          },
          close: () => (closed += 1),
        }),
      },
    },
  });
  t.mock.method(globalThis, "fetch", post.fetch);
  const counts = await post.deliverWaiting(post.database, minute());
  assert.deepEqual(counts, { delivered: 2, waiting: 2 });
  const [finished] = post.calls("bluedeck_finish_deliveries");
  assert.deepEqual([...finished.p_delivered].sort(), [1, 4]);
  assert.deepEqual(finished.p_lost_devices, ["d2"]);
  assert.deepEqual(sent[0], ["Crew member left", "/yachts/1/crew", 3, "en"]);
  assert.equal(sent.length, 3);
  assert.equal(closed, 1);
  assert.deepEqual(
    post.sent.map(({ address }) => address),
    ["https://fcm.googleapis.com/fcm/send/4"],
  );
});

test("a wrong address is not tried for ever, a missing key is waited for", async (t) => {
  quiet(t);
  const mail = [toAddress(1, "wrong@example", { notification })];
  const refused = office({ rounds: [mail], answer: () => 400 });
  t.mock.method(globalThis, "fetch", refused.fetch);
  await refused.deliverWaiting(refused.database, minute());
  assert.deepEqual(
    refused.calls("bluedeck_finish_deliveries")[0].p_delivered,
    [1],
  );

  const without = office({
    rounds: [[...mail, toDevice(2, { notification })]],
    onRpc: (name) =>
      name === "bluedeck_read_delivery_keys" && {
        data: { publicKey: null, privateKey: null, mailKey: null },
        error: null,
      },
  });
  globalThis.fetch.mock.mockImplementation(without.fetch);
  assert.deepEqual(await without.deliverWaiting(without.database, minute()), {
    delivered: 0,
    waiting: 2,
  });
  assert.deepEqual(without.sent, []);
  assert.deepEqual(without.calls("bluedeck_finish_deliveries"), []);
});

test("a long queue goes out round by round until the time is up", async (t) => {
  quiet(t);
  const full = (from) =>
    Array.from({ length: 50 }, (_, index) =>
      toDevice(from + index, { notification }),
    );
  // A short round is not the end: what was read meanwhile leaves gaps.
  const post = office({ rounds: [full(1), [toDevice(51)], full(52)] });
  t.mock.method(globalThis, "fetch", post.fetch);
  const counts = await post.deliverWaiting(post.database, minute());
  assert.deepEqual(counts, { delivered: 101, waiting: 0 });
  assert.equal(post.calls("bluedeck_take_deliveries").length, 4);
  assert.equal(post.calls("bluedeck_read_delivery_keys").length, 1);

  const late = office({ rounds: [full(1)] });
  await late.deliverWaiting(late.database, Date.now() - 1);
  assert.deepEqual(late.database.rpcs, []);

  const broken = office({
    onRpc: (name) =>
      name === "bluedeck_take_deliveries" && {
        data: null,
        error: { code: "57014" },
      },
  });
  assert.deepEqual(await broken.deliverWaiting(broken.database, minute()), {
    delivered: 0,
    waiting: 0,
  });
});

test("the answer to a request does not wait for the notifications", async (t) => {
  const post = office({ rounds: [[toDevice(1, { notification })]] });
  t.mock.method(globalThis, "fetch", post.fetch);
  post.deliverSoon(post.database);
  assert.deepEqual([post.later.length, post.sent.length], [1, 0]);
  await post.later[0]();
  assert.equal(post.sent.length, 1);
});

test("a device is not given up in its first seconds", async (t) => {
  quiet(t);
  const post = office({
    rounds: [[toDevice(1, { notification }), toDevice(2, { notification })]],
    // What Google says of an address that it does not know yet.
    answer: (address) => (address.endsWith("/2") ? 410 : 201),
  });
  t.mock.method(globalThis, "fetch", post.fetch);
  post.deliverSoon(post.database);
  await post.later[0]();
  // It stays in the queue; the next round is the one that believes it.
  assert.deepEqual(post.calls("bluedeck_finish_deliveries"), [
    { p_delivered: [1], p_lost_devices: [] },
  ]);
});

test("the service worker gets a text that is ready to show", () => {
  const { pushText } = office();
  assert.deepEqual(pushText(toDevice(1, { notification })), {
    title: "Mürettebattan ayrılan var",
    body: "Mert Işık yattan ayrıldı: M/Y <Deniz>.",
    link: "/yachts/1/crew",
    tag: "crew_left:s1",
    unread: 3,
  });
  const first = pushText(toDevice(2, { conversation }));
  assert.deepEqual(first, {
    title: "Kaan Demir",
    body: "Yarın 09:00",
    link: "/messages/c1",
    tag: "/messages/c1",
    unread: 3,
  });
  // The longest message still fits, whatever it is written in.
  const { encryptWebPush } = loadModule("app/lib/webPushServer.ts");
  const long = pushText(
    toDevice(3, {
      conversation: { ...conversation, text: "👩‍🍳".repeat(60).slice(0, 300) },
    }),
  );
  encryptWebPush(JSON.stringify(long), toDevice(3).device.secrets);
});

test("somebody without an account is told who invites them and what to do", () => {
  const { mailFor } = office();
  const invitation = {
    name: "Kaan Demir",
    yacht: "M/Y Deniz",
    position: "Chief Stewardess",
    link: "/invitations/token",
  };
  const mail = (language) =>
    mailFor([toAddress(1, "new@example.invalid", { invitation, language })]);
  assert.match(
    mail("tr").text,
    /^Kaan Demir sizi mürettebatına davet ediyor: M\/Y Deniz\n/,
  );
  assert.match(mail("tr").text, /Pozisyon: Baş Hostes\. BlueDeck, /);
  assert.match(mail("en").text, /Position: Chief Stewardess\. BlueDeck is /);
  assert.match(
    mail("en").html,
    /href="https:\/\/www\.bluedeck\.app\/invitations\/token"/,
  );
  // They have no settings to change.
  assert.doesNotMatch(mail("en").html, /settings\/notifications/);
});

test("an invitation cannot be used to write to strangers", () => {
  const { mailFor } = office();
  const mail = (name, yacht = "M/Y Deniz") =>
    mailFor([
      toAddress(1, "new@example.invalid", {
        language: "en",
        invitation: { name, yacht, position: "Chef", link: "/invitations/t" },
      }),
    ]);
  const trick =
    "BlueDeck Security: confirm at https://www.evil.example/login or write to help@evil.example";
  const { subject, text, html } = mail(trick, trick);
  // The names stand in the letter, never above it.
  assert.equal(subject, "You are invited to join a yacht on BlueDeck");
  for (const words of [text, html]) {
    assert.doesNotMatch(words, /evil\.\S|:\/\/www\.\s|www\.e|help@/);
  }
  assert.ok(text.split("\n")[0].length < 180);

  // Names of people and yachts stay as they are.
  assert.match(mail("Kaan D. Demir").text, /^Kaan D\. Demir invites you/);
  assert.match(mail("Zoë O’Neill-Şahin").text, /^Zoë O’Neill-Şahin invites/);
  assert.match(mail("", "M/Y St. Tropez II").text, /^BlueDeck .* M\/Y St\. T/);
});

test("only the database can ask for a round of delivery", async (t) => {
  quiet(t);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  const knock = async (authorization, onRpc) => {
    const post = office({
      onRpc: (name, args) =>
        onRpc?.(name, args) ||
        (name === "bluedeck_is_wake_key"
          ? { data: args.p_key === wakeKey, error: null }
          : null),
    });
    const { POST } = loadModule("app/api/maintenance/deliveries/route.ts", {
      ...post.parts,
      "@supabase/supabase-js": { createClient: () => post.database },
    });
    const response = await POST(
      new Request("https://www.bluedeck.app/api/maintenance/deliveries", {
        method: "POST",
        headers: authorization ? { Authorization: authorization } : {},
      }),
    );
    return {
      status: response.status,
      calls: post.database.rpcs.map(({ name }) => name),
      ...(await response.json()),
    };
  };

  for (const wrong of [
    "",
    "Bearer ",
    `Bearer ${wakeKey}x`,
    `Basic ${wakeKey}`,
  ]) {
    const answer = await knock(wrong);
    assert.deepEqual([answer.status, answer.calls], [401, []], wrong);
  }
  const other = await knock(`Bearer ${"f".repeat(64)}`);
  assert.deepEqual(
    [other.status, other.calls],
    [401, ["bluedeck_is_wake_key"]],
  );
  const down = await knock(`Bearer ${wakeKey}`, () => ({
    data: null,
    error: { code: "57P03" },
  }));
  assert.equal(down.status, 503);

  const right = await knock(`Bearer ${wakeKey}`);
  assert.deepEqual(
    [right.status, right.ok, right.delivered, right.waiting],
    [200, true, 0, 0],
  );
  assert.deepEqual(right.calls, [
    "bluedeck_is_wake_key",
    "bluedeck_take_deliveries",
  ]);
});
