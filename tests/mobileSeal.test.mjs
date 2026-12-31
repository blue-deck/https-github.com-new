import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadModule } from "./helpers/loadModule.mjs";

const { areWebPushSecrets, encryptWebPush } = loadModule(
  "app/lib/webPushServer.ts",
);
const place = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const sources = [
  "mobile/ios/Shared/Seal.swift",
  "mobile/ios/Shared/News.swift",
  "mobile/trial/phone.swift",
].map(place);
const folder = place("node_modules/.cache/bluedeck/");
const program = `${folder}phone`;

/** The part of the app that opens a notification, built once per change. */
function phone(t) {
  const isReady =
    existsSync(program) &&
    sources.every((path) => statSync(path).mtimeMs < statSync(program).mtimeMs);
  if (!isReady) {
    mkdirSync(folder, { recursive: true });
    execFileSync("swiftc", ["-parse-as-library", "-o", program, ...sources], {
      stdio: ["ignore", "ignore", "inherit"],
    });
  }
  const running = spawn(program, { stdio: ["pipe", "pipe", "inherit"] });
  t.after(() => running.kill());
  const lines = createInterface({ input: running.stdout })[
    Symbol.asyncIterator
  ]();
  return async (question) => {
    running.stdin.write(`${JSON.stringify(question)}\n`);
    return JSON.parse((await lines.next()).value);
  };
}

// Apple's own cryptography only comes with a Mac.
const onMac = { skip: process.platform !== "darwin" };

test("an iPhone opens what the site has sealed for it", onMac, async (t) => {
  const ask = phone(t);
  // The example of RFC 8291, section 5: the secret, then the private key.
  const keys = Buffer.concat(
    [
      "BTBZMqHH6r4Tts7J_aSIgg",
      "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
    ].map((part) => Buffer.from(part, "base64url")),
  ).toString("base64url");
  const sealed =
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";
  const { text } = await ask({ keys, sealed });
  assert.equal(text, "When I grow up, I want to be a watermelon");

  // Often enough to meet keys that begin with a zero.
  for (let round = 0; round < 60; round += 1) {
    const { keys: mine, ...known } = await ask({});
    assert.ok(areWebPushSecrets(known.p256dh, known.auth));
    const news = {
      title: "Kaan Demir",
      body: "Yarın 09:00 👍".repeat(1 + (round % 9)),
      link: `/messages/${round}`,
      tag: "one",
      unread: round,
    };
    const parcel = encryptWebPush(JSON.stringify(news), known);
    const opened = await ask({
      keys: mine,
      sealed: parcel.toString("base64url"),
    });
    assert.deepEqual(opened, {
      text: JSON.stringify(news),
      title: news.title,
      link: news.link,
    });
  }
});

test(
  "nobody else opens it, nor anything that was changed",
  onMac,
  async (t) => {
    const ask = phone(t);
    const mine = await ask({});
    const parcel = encryptWebPush('{"title":"x"}', mine);
    const closed = { text: "", title: "", link: "" };
    const other = await ask({});
    const sealed = parcel.toString("base64url");
    assert.deepEqual(await ask({ keys: other.keys, sealed }), closed);
    for (const at of [0, 25, 90, parcel.length - 1]) {
      const changed = Buffer.from(parcel);
      changed[at] ^= 1;
      assert.deepEqual(
        await ask({ keys: mine.keys, sealed: changed.toString("base64url") }),
        closed,
        `byte ${at}`,
      );
    }
    for (const nothing of ["", "AA", sealed.slice(0, 80)]) {
      assert.deepEqual(await ask({ keys: mine.keys, sealed: nothing }), closed);
    }
  },
);
