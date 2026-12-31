import "server-only";

import {
  createCipheriv,
  createECDH,
  createHash,
  createPrivateKey,
  hkdfSync,
  randomBytes,
  sign,
} from "node:crypto";
import { BLUEDECK_SITE_URL } from "./site";
import { noteFailure } from "./siteErrorsServer";

/** Where a browser wants its messages, and the keys only it can open. */
export type WebPushDevice = {
  endpoint: string;
  /** The public key of the browser (65 bytes, base64url). */
  p256dh: string;
  /** The secret shared with the browser (16 bytes, base64url). */
  auth: string;
};

/** The key pair that says a message comes from BlueDeck (VAPID). */
export type WebPushKeys = { publicKey: string; privateKey: string };

/** "gone": this browser no longer wants messages. "later": try once more. */
export type WebPushResult = "sent" | "gone" | "later";

// The most a push service takes: one record with the header in front, the
// text, its end mark and the tag of the cipher.
const recordSize = 4_096;
export const webPushTextLimit = recordSize - 86 - 17;
// A phone that was off for longer finds everything in BlueDeck itself.
const keepSeconds = 3 * 24 * 60 * 60;

// The server sends to an address that comes from a browser. Only the push
// services of the browsers are ever called, never an address of our own.
const pushServices = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  // Not the one for apps, see applePushServer.ts.
  /^(?!api\.)([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

export function isWebPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1_024) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      pushServices.some((service) => service.test(url.hostname))
    );
  } catch {
    return false;
  }
}

/** Both keys of a browser have exactly one possible length. */
export function areWebPushSecrets(p256dh: unknown, auth: unknown) {
  return (
    typeof p256dh === "string" &&
    typeof auth === "string" &&
    /^[\w-]{87}$/.test(p256dh) &&
    bytes(p256dh)[0] === 4 &&
    /^[\w-]{22}$/.test(auth)
  );
}

/** Hands a text to the push service of the browser. */
export async function sendWebPush(
  device: WebPushDevice,
  text: string,
  keys: WebPushKeys,
  {
    subject,
    urgent,
    ask = fetch,
  }: {
    /** A newer message about the same replaces one that is still waiting. */
    subject: string;
    urgent: boolean;
    ask?: typeof fetch;
  },
): Promise<WebPushResult> {
  try {
    const response = await ask(device.endpoint, {
      method: "POST",
      headers: {
        Authorization: webPushAuthorization(device.endpoint, keys),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(keepSeconds),
        Topic: createHash("sha256")
          .update(subject)
          .digest("base64url")
          .slice(0, 32),
        Urgency: urgent ? "high" : "normal",
      },
      body: new Uint8Array(encryptWebPush(text, device)),
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    // Nobody reads the answer, but an open one keeps the connection busy.
    await response.body?.cancel();
    if (response.ok) return "sent";
    if (response.status === 404 || response.status === 410) return "gone";
    noteFailure("deliveries", "push_refused", {
      status: response.status,
      message: new URL(device.endpoint).hostname,
    });
    return "later";
  } catch {
    return "later";
  }
}

export function createWebPushKeys(): WebPushKeys {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  return {
    publicKey: pair.getPublicKey("base64url"),
    // Leading zeros would be cut off, and the key would be too short.
    privateKey: pair.getPrivateKey().toString("hex").padStart(64, "0"),
  };
}

/** Encrypts a text so that only this browser can read it (RFC 8291). */
export function encryptWebPush(
  text: string,
  device: Pick<WebPushDevice, "p256dh" | "auth">,
  once: { salt?: Buffer; privateKey?: Buffer } = {},
) {
  const content = Buffer.from(text, "utf8");
  if (content.length > webPushTextLimit) {
    throw new Error("web_push_text_too_long");
  }
  const salt = once.salt || randomBytes(16);
  const sender = createECDH("prime256v1");
  if (once.privateKey) sender.setPrivateKey(once.privateKey);
  else sender.generateKeys();
  const senderKey = sender.getPublicKey();
  const receiverKey = bytes(device.p256dh);

  const secret = derive(
    sender.computeSecret(receiverKey),
    bytes(device.auth),
    Buffer.concat([Buffer.from("WebPush: info\0"), receiverKey, senderKey]),
    32,
  );
  const key = derive(secret, salt, "Content-Encoding: aes128gcm\0", 16);
  const nonce = derive(secret, salt, "Content-Encoding: nonce\0", 12);

  const cipher = createCipheriv("aes-128-gcm", key, nonce);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(recordSize);
  return Buffer.concat([
    salt,
    size,
    Buffer.from([senderKey.length]),
    senderKey,
    cipher.update(content),
    // Marks the last (here: only) record.
    cipher.update(Buffer.from([2])),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}

/** Proves to the push service who sends (RFC 8292). */
export function webPushAuthorization(
  endpoint: string,
  keys: WebPushKeys,
  now = Date.now(),
) {
  const head = json({ typ: "JWT", alg: "ES256" });
  const body = json({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1_000) + 12 * 60 * 60,
    // Whom a push service can turn to.
    sub: `${BLUEDECK_SITE_URL}/support`,
  });
  const publicKey = bytes(keys.publicKey);
  const key = createPrivateKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      x: publicKey.subarray(1, 33).toString("base64url"),
      y: publicKey.subarray(33).toString("base64url"),
      d: Buffer.from(keys.privateKey, "hex").toString("base64url"),
    },
  });
  const signature = sign("sha256", Buffer.from(`${head}.${body}`), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  return `vapid t=${head}.${body}.${signature.toString("base64url")}, k=${keys.publicKey}`;
}

function derive(
  secret: Buffer,
  salt: Buffer,
  info: Buffer | string,
  length: number,
) {
  return Buffer.from(hkdfSync("sha256", secret, salt, info, length));
}

function bytes(value: string) {
  return Buffer.from(value, "base64url");
}

function json(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
