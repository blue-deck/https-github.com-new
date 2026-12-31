import assert from "node:assert/strict";
import {
  createDecipheriv,
  createECDH,
  createPublicKey,
  generateKeyPairSync,
  hkdfSync,
  verify,
} from "node:crypto";
import { once } from "node:events";
import { connect, createServer } from "node:http2";
import { createServer as createPlainServer } from "node:net";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const team = "TEAM123456";
const token = "0123456789abcdef".repeat(4);
const live = `https://api.push.apple.com/3/device/${token}`;
const pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
const file = pair.privateKey.export({ format: "pem", type: "pkcs8" });

/** A phone with keys of its own, and how its app opens what comes. */
const pocket = createECDH("prime256v1");
pocket.generateKeys();
const auth = Buffer.from("0123456789abcdef");
const phone = {
  endpoint: live,
  p256dh: pocket.getPublicKey("base64url"),
  auth: auth.toString("base64url"),
};
function openSeal(sealed) {
  const body = Buffer.from(sealed, "base64url");
  const [salt, senderKey] = [body.subarray(0, 16), body.subarray(21, 86)];
  const derive = (secret, from, info, length) =>
    Buffer.from(hkdfSync("sha256", secret, from, info, length));
  const secret = derive(
    pocket.computeSecret(senderKey),
    auth,
    Buffer.concat([
      Buffer.from("WebPush: info\0"),
      pocket.getPublicKey(),
      senderKey,
    ]),
    32,
  );
  const cipher = createDecipheriv(
    "aes-128-gcm",
    derive(secret, salt, "Content-Encoding: aes128gcm\0", 16),
    derive(secret, salt, "Content-Encoding: nonce\0", 12),
  );
  cipher.setAuthTag(body.subarray(-16));
  const text = Buffer.concat([
    cipher.update(body.subarray(86, -16)),
    cipher.final(),
  ]);
  return JSON.parse(text.subarray(0, -1));
}

/** Apple on this computer: what it was asked, and what it answers. */
async function apple(t, answer = () => [200]) {
  const asked = [];
  const lines = [];
  const server = createServer();
  server.on("session", (line) => lines.push(line));
  server.on("stream", (stream, headers) => {
    let body = "";
    stream.on("data", (part) => (body += part));
    stream.on("end", () => {
      asked.push({ headers, body: JSON.parse(body), size: body.length });
      const said = answer(headers);
      if (!said) return;
      const [status, reason] = said;
      if (!status) return stream.destroy();
      stream.respond({ ":status": status });
      stream.end(reason ? JSON.stringify({ reason }) : "");
    });
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => {
    for (const line of lines) line.destroy();
    server.close();
  });
  return {
    asked,
    lines,
    open: () => connect(`http://127.0.0.1:${server.address().port}`),
  };
}

/** The sender, with this key in the settings of the hosting. */
function sender(t, { key = file, id = "KEY1234567", account = team } = {}) {
  const noted = [];
  for (const [name, value] of Object.entries({
    APPLE_PUSH_KEY: key,
    APPLE_PUSH_KEY_ID: id,
  })) {
    process.env[name] = value;
    t.after(() => delete process.env[name]);
  }
  const parts = loadModule("app/lib/applePushServer.ts", {
    "app/lib/storeApps.ts": { appId: "app.bluedeck", appleTeamId: account },
    "app/lib/siteErrorsServer.ts": {
      noteFailure: (place, event, error) => noted.push([event, error]),
    },
  });
  return { ...parts, noted };
}

const news = {
  title: "Kaan Demir",
  body: "Yarın 09:00 👍",
  link: "/messages/c1",
  tag: "/messages/c1",
  unread: 3,
};

test("Apple carries the news, and only the phone can read it", async (t) => {
  const post = sender(t);
  const { asked, lines, open } = await apple(t);
  const line = post.openAppleLine(open);
  assert.equal(await line.send(phone, news, "tr"), "sent");
  assert.equal(await line.send(phone, { ...news, unread: 4 }, "en"), "sent");
  line.close();
  assert.equal(lines.length, 1, "one line for a whole round");

  const [{ headers, body, size }, later] = asked;
  assert.equal(headers[":path"], `/3/device/${token}`);
  assert.equal(headers["apns-topic"], "app.bluedeck");
  assert.equal(headers["apns-push-type"], "alert");
  assert.deepEqual(body.aps, {
    alert: { title: "BlueDeck", body: "Sizi bekleyen bir yenilik var." },
    badge: 3,
    sound: "default",
    "mutable-content": 1,
  });
  assert.equal(later.body.aps.alert.body, "Something is new for you.");
  assert.deepEqual(openSeal(body.sealed), news);
  assert.ok(size <= 4_096, `${size} bytes`);

  // Neither the text nor what it is about can be read on the way.
  const seen = JSON.stringify([headers, { ...body, sealed: "" }]);
  assert.doesNotMatch(seen, /Kaan|09:00|messages/);
  // A newer message about the same replaces the older one.
  const place = headers["apns-collapse-id"];
  assert.ok(place.length <= 64);
  assert.equal(later.headers["apns-collapse-id"], place);
});

test("the longest message of a conversation still fits", async (t) => {
  const { asked, open } = await apple(t);
  const line = sender(t).openAppleLine(open);
  const longest = { ...news, title: "Ş".repeat(120), body: "👍".repeat(150) };
  assert.equal(await line.send(phone, longest, "tr"), "sent");
  line.close();
  assert.ok(asked[0].size <= 4_096, `${asked[0].size} bytes`);
});

test("Apple can tell that it comes from BlueDeck", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2027, 0, 1) });
  const { asked, open } = await apple(t);
  const line = sender(t).openAppleLine(open);
  const pass = async () => {
    await line.send(phone, news, "tr");
    return asked.at(-1).headers.authorization;
  };
  const first = await pass();
  const [head, claims, signature] = first.match(/^bearer (.+)$/)[1].split(".");
  const read = (part) => JSON.parse(Buffer.from(part, "base64url"));
  assert.deepEqual(read(head), { alg: "ES256", kid: "KEY1234567" });
  assert.deepEqual(read(claims), {
    iss: team,
    iat: Date.UTC(2027, 0, 1) / 1_000,
  });
  assert.ok(
    verify(
      "sha256",
      Buffer.from(`${head}.${claims}`),
      {
        key: createPublicKey(
          pair.publicKey.export({ format: "pem", type: "spki" }),
        ),
        dsaEncoding: "ieee-p1363",
      },
      Buffer.from(signature, "base64url"),
    ),
  );
  // Apple does not like a new one every time, nor one older than an hour.
  t.mock.timers.tick(30 * 60_000);
  assert.equal(await pass(), first);
  t.mock.timers.tick(20 * 60_000);
  assert.notEqual(await pass(), first);
  line.close();
});

test("a device that is gone is forgotten, everything else is tried again", async (t) => {
  const post = sender(t);
  for (const [answer, result, isNoted] of [
    [[410, "Unregistered"], "gone", false],
    [[400, "BadDeviceToken"], "gone", false],
    [[400, "BadTopic"], "later", true],
    [[403, "InvalidProviderToken"], "later", true],
    [[503, "ServiceUnavailable"], "later", true],
    [[0], "later", false],
  ]) {
    post.noted.length = 0;
    const { open } = await apple(t, () => answer);
    const line = post.openAppleLine(open);
    assert.equal(await line.send(phone, news, "tr"), result, answer.join(" "));
    assert.equal(post.noted.length > 0, isNoted, answer.join(" "));
    line.close();
  }
  // Nobody there at all.
  const line = post.openAppleLine(() => connect("http://127.0.0.1:9"));
  assert.equal(await line.send(phone, news, "tr"), "later");
  line.close();
});

test("Apple keeps nobody waiting for longer than five seconds", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const post = sender(t);
  const within = async (line, asked) => {
    const answers = [1, 2].map(() => line.send(phone, news, "tr"));
    await asked;
    t.mock.timers.tick(4_999);
    const early = await Promise.race([answers[0], tick()]);
    t.mock.timers.tick(1);
    assert.deepEqual(await Promise.all(answers), ["later", "later"]);
    line.close();
    return early;
  };
  // A few turns of the program, without its clock.
  const tick = async () => {
    for (let turn = 0; turn < 20; turn += 1) await new Promise(setImmediate);
    return "waits";
  };

  // The line stands, but nobody says a word.
  const silent = await apple(t, () => null);
  const heard = new Promise((resolve) => {
    const look = () =>
      silent.asked.length < 2 ? setImmediate(look) : resolve();
    look();
  });
  assert.equal(await within(post.openAppleLine(silent.open), heard), "waits");

  // Somebody picks up, but the line never comes to stand.
  const calls = [];
  const mute = createPlainServer((call) => calls.push(call));
  mute.listen(0, "127.0.0.1");
  await once(mute, "listening");
  t.after(() => {
    for (const call of calls) call.destroy();
    mute.close();
  });
  const line = post.openAppleLine(() =>
    connect(`https://127.0.0.1:${mute.address().port}`),
  );
  assert.equal(await within(line, once(mute, "connection")), "waits");
});

test("the key is read however it was copied", async (t) => {
  for (const key of [
    file,
    file.trim().replaceAll("\n", " "),
    file.replaceAll("\n", "\\n"),
    file.replaceAll("\n", "\r\n"),
  ]) {
    assert.equal(sender(t, { key }).reachesAppleDevices(), true);
  }
  for (const given of [
    { key: "" },
    { id: " " },
    { account: "" },
    { key: "not a key" },
  ]) {
    const post = sender(t, given);
    assert.equal(post.reachesAppleDevices(), false, JSON.stringify(given));
    const line = post.openAppleLine(() => assert.fail("nobody is called"));
    assert.equal(await line.send(phone, news, "tr"), "later");
  }
});

test("only the address of an iPhone or iPad leads to Apple", (t) => {
  const { isAppleDevice } = sender(t);
  const { isWebPushEndpoint } = loadModule("app/lib/webPushServer.ts");
  for (const address of [
    live,
    `https://api.sandbox.push.apple.com/3/device/${token}`,
  ]) {
    assert.equal(isAppleDevice(address), true, address);
    assert.equal(isWebPushEndpoint(address), false, address);
  }
  for (const address of [
    `http://api.push.apple.com/3/device/${token}`,
    `https://api.push.apple.com.evil.example/3/device/${token}`,
    `https://api.push.apple.com/3/device/${token}/../x`,
    `https://api.push.apple.com/3/device/${token.toUpperCase()}`,
    "https://api.push.apple.com/3/device/12",
    "https://web.push.apple.com/abc",
    undefined,
  ]) {
    assert.equal(isAppleDevice(address), false, String(address));
  }
});
