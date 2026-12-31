import "server-only";

import {
  createHash,
  createPrivateKey,
  sign,
  type KeyObject,
} from "node:crypto";
import { connect, constants, type ClientHttp2Session } from "node:http2";
import type { Language } from "./languages";
import { noteFailure } from "./siteErrorsServer";
import { appId, appleTeamId } from "./storeApps";
import {
  encryptWebPush,
  type WebPushDevice,
  type WebPushResult,
} from "./webPushServer";

/**
 * Notifications for the app on an iPhone or iPad. They go through Apple, but
 * what they say is sealed for this one device, just as for a browser. The app
 * opens it there (mobile/ios/News), and Apple only sees that something comes.
 */

/** What the app shows, and the number on its icon. */
type News = { tag: string; unread: number };

// A phone that was off for longer finds everything in BlueDeck itself.
const keepSeconds = 3 * 24 * 60 * 60;
const patience = 5_000;
/** Apple wants to see the same pass for 20 minutes at least, 60 at most. */
const passLasts = 40 * 60 * 1_000;

/** Shown should the app not be able to open what it got. */
const sealedText: Record<Language, string> = {
  en: "Something is new for you.",
  tr: "Sizi bekleyen bir yenilik var.",
};

/** The app writes the address of its device like that of a browser. */
export function isAppleDevice(address: unknown): address is string {
  return (
    typeof address === "string" &&
    /^https:\/\/api\.(?:sandbox\.)?push\.apple\.com\/3\/device\/[0-9a-f]{64,200}$/.test(
      address,
    )
  );
}

/** Whether BlueDeck has the key of its Apple account. */
export function reachesAppleDevices() {
  return Boolean(readKey());
}

/** A line to Apple for one round of delivery; close it afterwards. */
export function openAppleLine(open: typeof connect = connect) {
  const lines = new Map<string, ClientHttp2Session>();

  function lineTo(origin: string) {
    const known = lines.get(origin);
    if (known && !known.closed && !known.destroyed) return known;
    const line = open(origin);
    // Whoever waits for an answer hears of it as well.
    line.on("error", () => line.destroy());
    // Before the line stands, nothing that was asked can be taken back.
    const limit = setTimeout(() => line.destroy(), patience);
    line.once("connect", () => clearTimeout(limit));
    line.once("close", () => clearTimeout(limit));
    lines.set(origin, line);
    return line;
  }

  return {
    async send(
      device: WebPushDevice,
      news: News,
      language: Language,
    ): Promise<WebPushResult> {
      const key = readKey();
      if (!key) return "later";
      try {
        const { origin, pathname } = new URL(device.endpoint);
        const { status, reason } = await ask(
          lineTo(origin),
          {
            ":method": "POST",
            ":path": pathname,
            authorization: `bearer ${passFor(key)}`,
            "apns-topic": appId,
            "apns-push-type": "alert",
            "apns-priority": "10",
            "apns-expiration": String(
              Math.floor(Date.now() / 1_000) + keepSeconds,
            ),
            // A newer message about the same takes the place of the older one.
            "apns-collapse-id": createHash("sha256")
              .update(news.tag)
              .digest("base64url"),
          },
          JSON.stringify({
            aps: {
              alert: { title: "BlueDeck", body: sealedText[language] },
              badge: news.unread,
              sound: "default",
              // Lets the app open the seal before anything is shown.
              "mutable-content": 1,
            },
            sealed: encryptWebPush(JSON.stringify(news), device).toString(
              "base64url",
            ),
          }),
        );
        if (status === 200) return "sent";
        // The app is gone from this device, or its address was never good.
        if (status === 410 || reason === "BadDeviceToken") return "gone";
        noteFailure("deliveries", "push_refused", {
          status,
          message: `api.push.apple.com ${reason}`,
        });
        return "later";
      } catch {
        return "later";
      }
    },
    close() {
      for (const line of lines.values()) line.close();
      lines.clear();
    },
  };
}

function ask(
  line: ClientHttp2Session,
  headers: Record<string, string>,
  body: string,
) {
  return new Promise<{ status: number; reason: string }>((resolve, reject) => {
    const question = line.request(headers);
    let status = 0;
    let answer = "";
    question.setEncoding("utf8");
    const limit = setTimeout(
      () => question.close(constants.NGHTTP2_CANCEL),
      patience,
    );
    question.on("response", (head) => (status = Number(head[":status"])));
    question.on("data", (part) => (answer += part));
    question.on("error", reject);
    question.on("close", () => {
      clearTimeout(limit);
      if (status) resolve({ status, reason: readReason(answer) });
      else reject(new Error("no_answer"));
    });
    question.end(body);
  });
}

function readReason(answer: string) {
  try {
    return String(JSON.parse(answer).reason || "");
  } catch {
    return "";
  }
}

type AppleKey = { id: string; key: KeyObject };

let known: { written: string; key: KeyObject | null } | null = null;

/**
 * The key comes as a file of text. Whoever copies it into the settings of the
 * hosting may lose its line breaks, so only what stands between is read.
 */
function readKey(): AppleKey | null {
  const id = process.env.APPLE_PUSH_KEY_ID?.trim() || "";
  const written = process.env.APPLE_PUSH_KEY || "";
  if (!appleTeamId || !id || !written) return null;
  if (known?.written !== written) {
    known = { written, key: null };
    try {
      known.key = createPrivateKey({
        key: Buffer.from(
          written.replace(/-----[^-]+-----|\\n|\s/g, ""),
          "base64",
        ),
        format: "der",
        type: "pkcs8",
      });
    } catch (error) {
      noteFailure("deliveries", "apple_key_not_readable", error);
    }
  }
  return known.key && { id, key: known.key };
}

let pass: { id: string; text: string; madeAt: number } | null = null;

/** Proves to Apple who sends. */
function passFor({ id, key }: AppleKey) {
  if (pass?.id === id && Date.now() - pass.madeAt < passLasts) return pass.text;
  const madeAt = Date.now();
  const words = [
    { alg: "ES256", kid: id },
    { iss: appleTeamId, iat: Math.floor(madeAt / 1_000) },
  ]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");
  const signature = sign("sha256", Buffer.from(words), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  pass = { id, text: `${words}.${signature.toString("base64url")}`, madeAt };
  return pass.text;
}
