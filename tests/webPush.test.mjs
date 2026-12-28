import assert from "node:assert/strict";
import {
  createDecipheriv,
  createECDH,
  createPublicKey,
  hkdfSync,
  verify,
} from "node:crypto";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const {
  areWebPushSecrets,
  createWebPushKeys,
  encryptWebPush,
  isWebPushEndpoint,
  sendWebPush,
  webPushAuthorization,
  webPushTextLimit,
} = loadModule("app/lib/webPushServer.ts");

const bytes = (text) => Buffer.from(text, "base64url");

/** A browser with keys of its own, which opens what was sent to it. */
function browser() {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const auth = Buffer.from("0123456789abcdef");
  return {
    p256dh: pair.getPublicKey("base64url"),
    auth: auth.toString("base64url"),
    open(body) {
      const salt = body.subarray(0, 16);
      const senderKey = body.subarray(21, 86);
      const content = body.subarray(86);
      const derive = (secret, from, info, length) =>
        Buffer.from(hkdfSync("sha256", secret, from, info, length));
      const secret = derive(
        pair.computeSecret(senderKey),
        auth,
        Buffer.concat([
          Buffer.from("WebPush: info\0"),
          pair.getPublicKey(),
          senderKey,
        ]),
        32,
      );
      const cipher = createDecipheriv(
        "aes-128-gcm",
        derive(secret, salt, "Content-Encoding: aes128gcm\0", 16),
        derive(secret, salt, "Content-Encoding: nonce\0", 12),
      );
      cipher.setAuthTag(content.subarray(-16));
      const text = Buffer.concat([
        cipher.update(content.subarray(0, -16)),
        cipher.final(),
      ]);
      assert.equal(text.at(-1), 2, "the only record is the last one");
      return text.subarray(0, -1).toString();
    },
  };
}

test("a message is encrypted exactly as the standard describes", () => {
  // The example of RFC 8291, section 5 and appendix A.
  const body = encryptWebPush(
    "When I grow up, I want to be a watermelon",
    {
      p256dh:
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      auth: "BTBZMqHH6r4Tts7J_aSIgg",
    },
    {
      salt: bytes("DGv6ra1nlYgDCS1FRnbzlw"),
      privateKey: bytes("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"),
    },
  );
  assert.equal(
    body.toString("base64url"),
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
  );
});

test("only the browser it is for can read a message", () => {
  const mine = browser();
  assert.ok(areWebPushSecrets(mine.p256dh, mine.auth));
  const longest = "ş".repeat(Math.floor(webPushTextLimit / 2));
  for (const text of ["Yeni başvuru 👍", longest]) {
    const message = encryptWebPush(text, mine);
    assert.equal(mine.open(message), text);
    // More than this no push service takes.
    assert.ok(message.length <= 4_096, `${message.length} bytes`);
  }
  assert.throws(() => browser().open(encryptWebPush("Merhaba", mine)));
  assert.throws(() => encryptWebPush("x".repeat(webPushTextLimit + 1), mine));
});

test("the push service can tell that a message comes from BlueDeck", () => {
  // Often enough to meet keys and signatures that begin with a zero.
  for (let round = 0; round < 300; round += 1) {
    const keys = createWebPushKeys();
    assert.match(keys.privateKey, /^[0-9a-f]{64}$/);
    const now = Date.UTC(2027, 0, 1);
    const [, token, key] = webPushAuthorization(
      "https://web.push.apple.com/QGuQyavXutnMH",
      keys,
      now,
    ).match(/^vapid t=(.+), k=(.+)$/);
    assert.equal(key, keys.publicKey);
    const [head, body, signature] = token.split(".");
    assert.deepEqual(JSON.parse(bytes(head)), { typ: "JWT", alg: "ES256" });
    assert.deepEqual(JSON.parse(bytes(body)), {
      aud: "https://web.push.apple.com",
      exp: now / 1_000 + 12 * 60 * 60,
      sub: "https://www.bluedeck.app/support",
    });
    const point = bytes(key);
    const publicKey = createPublicKey({
      format: "jwk",
      key: {
        kty: "EC",
        crv: "P-256",
        x: point.subarray(1, 33).toString("base64url"),
        y: point.subarray(33).toString("base64url"),
      },
    });
    assert.ok(
      verify(
        "sha256",
        Buffer.from(`${head}.${body}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        bytes(signature),
      ),
    );
  }
});

test("BlueDeck writes only to the push services of the browsers", () => {
  for (const address of [
    "https://fcm.googleapis.com/fcm/send/x",
    "https://web.push.apple.com/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
    "https://wns2-par02p.notify.windows.com/w/?token=x",
  ]) {
    assert.equal(isWebPushEndpoint(address), true, address);
  }
  for (const address of [
    "http://fcm.googleapis.com/x",
    "https://fcm.googleapis.com.evil.example/x",
    "https://evilpush.apple.com/x",
    "https://169.254.169.254/latest",
    "https://localhost/x",
    "https://user@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    `https://fcm.googleapis.com/${"x".repeat(1_024)}`,
    "fcm.googleapis.com",
    null,
    { href: "https://fcm.googleapis.com/x" },
  ]) {
    assert.equal(isWebPushEndpoint(address), false, String(address));
  }
});

test("the keys of a browser have one possible form", () => {
  const { p256dh, auth } = browser();
  assert.equal(areWebPushSecrets(p256dh, auth), true);
  for (const [one, other] of [
    [auth, p256dh],
    [p256dh.slice(1), auth],
    [`A${p256dh.slice(1)}`, auth],
    [p256dh, `${auth}=`],
    [p256dh, undefined],
    [1, 2],
  ]) {
    assert.equal(areWebPushSecrets(one, other), false);
  }
});

test("the answer of the push service decides what happens next", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const mine = browser();
  const device = { endpoint: "https://fcm.googleapis.com/fcm/send/x", ...mine };
  const asked = [];
  const send = (answer, more = {}) =>
    sendWebPush(device, "Merhaba", createWebPushKeys(), {
      subject: "/messages/1",
      urgent: true,
      ask: async (address, options) => {
        asked.push([address, options]);
        if (answer instanceof Error) throw answer;
        return new Response(null, { status: answer });
      },
      ...more,
    });

  assert.equal(await send(201), "sent");
  // This browser has said goodbye.
  assert.equal(await send(404), "gone");
  assert.equal(await send(410), "gone");
  for (const problem of [429, 500, 403, new Error("no connection")]) {
    assert.equal(await send(problem), "later");
  }
  // The log says which service, never whose device.
  assert.equal(log.mock.callCount(), 3);
  assert.doesNotMatch(JSON.stringify(log.mock.calls), /fcm\/send\/x/);

  const [[address, { headers, body, redirect }]] = asked;
  assert.equal(address, device.endpoint);
  assert.equal(redirect, "error");
  assert.equal(headers.Urgency, "high");
  assert.match(headers.Topic, /^[\w-]{32}$/);
  assert.equal(mine.open(Buffer.from(body)), "Merhaba");
  // The next message about the same replaces one that still waits.
  assert.equal(asked[1][1].headers.Topic, headers.Topic);
  await send(201, { subject: "/messages/2", urgent: false });
  const other = asked.at(-1)[1].headers;
  assert.notEqual(other.Topic, headers.Topic);
  assert.equal(other.Urgency, "normal");
});
