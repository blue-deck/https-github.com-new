import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const iPhone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1";
const mac =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15";
const android =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36";

function refusal(name) {
  return Object.assign(new Error("refused"), { name });
}

/**
 * `sheet` is what the share sheet does each time it is opened: nothing when
 * the member takes the file, otherwise the name of the error.
 */
function device(
  t,
  {
    agent = iPhone,
    touch = 5,
    shares = true,
    sheet = [],
    wants = true,
    language = "tr",
    app = false,
  } = {},
) {
  const seen = { shared: [], downloads: [], questions: [] };
  const link = {
    click: () => seen.downloads.push(link.download),
    remove() {},
  };
  const browser = {
    navigator: {
      userAgent: agent,
      maxTouchPoints: touch,
      ...(shares && {
        canShare: ({ files }) => files.every(({ name }) => /pdf$/.test(name)),
        async share({ files }) {
          seen.shared.push(...files.map(({ name, type }) => `${name} ${type}`));
          const problem = sheet.shift();
          if (problem) throw refusal(problem);
        },
      }),
    },
    document: {
      documentElement: { lang: language },
      createElement: () => link,
      body: { appendChild() {} },
    },
    window: {
      setTimeout() {},
      localStorage: { getItem: () => language },
      ...(app && { webkit: { messageHandlers: { bluedeck: {} } } }),
    },
  };
  for (const [name, value] of Object.entries(browser)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() =>
      before
        ? Object.defineProperty(globalThis, name, before)
        : delete globalThis[name],
    );
  }
  const { saveFile } = loadModule("app/lib/saveFile.ts", {
    "app/lib/feedback.ts": {
      async confirmAction({ title, message }) {
        seen.questions.push(`${title}: ${message}`);
        return wants;
      },
    },
  });
  const pdf = new Blob(["%PDF"], { type: "application/pdf" });
  return { seen, save: (name = "crew.pdf") => saveFile(pdf, name) };
}

test("a computer and an Android phone download the file", async (t) => {
  for (const given of [
    { agent: mac, touch: 0 },
    { agent: android, touch: 5 },
  ]) {
    const { seen, save } = device(t, given);
    assert.equal(await save(), true);
    assert.deepEqual(seen, {
      shared: [],
      downloads: ["crew.pdf"],
      questions: [],
    });
  }
});

test("an iPhone and an iPad open the share sheet", async (t) => {
  for (const agent of [iPhone, mac]) {
    const { seen, save } = device(t, { agent });
    assert.equal(await save(), true);
    assert.deepEqual(seen, {
      shared: ["crew.pdf application/pdf"],
      downloads: [],
      questions: [],
    });
  }
});

test("the app downloads a file and shows it by itself", async (t) => {
  for (const agent of [iPhone, mac]) {
    const { seen, save } = device(t, { agent, app: true });
    assert.equal(await save(), true);
    assert.deepEqual(seen, {
      shared: [],
      downloads: ["crew.pdf"],
      questions: [],
    });
  }
});

test("closing the sheet is an answer", async (t) => {
  const { seen, save } = device(t, { sheet: ["AbortError"] });
  assert.equal(await save(), false);
  assert.deepEqual(seen.downloads, []);
  assert.deepEqual(seen.questions, []);
});

test("a file that took its time asks for another tap", async (t) => {
  const patient = device(t, { sheet: ["NotAllowedError"] });
  assert.equal(await patient.save(), true);
  assert.deepEqual(patient.seen.questions, ["Dosyanız hazır: crew.pdf"]);
  assert.equal(patient.seen.shared.length, 2);
  assert.deepEqual(patient.seen.downloads, []);

  const done = device(t, {
    sheet: ["NotAllowedError"],
    wants: false,
    language: "en",
  });
  assert.equal(await done.save(), false);
  assert.deepEqual(done.seen.questions, ["Your file is ready: crew.pdf"]);
  assert.equal(done.seen.shared.length, 1);
  assert.deepEqual(done.seen.downloads, []);
});

test("without a sheet for this file it is downloaded", async (t) => {
  const old = device(t, { shares: false });
  assert.equal(await old.save(), true);
  assert.deepEqual(old.seen.downloads, ["crew.pdf"]);

  const archive = device(t);
  assert.equal(await archive.save("bluedeck.zip"), true);
  assert.deepEqual(archive.seen.downloads, ["bluedeck.zip"]);

  for (const sheet of [["DataError"], ["NotAllowedError", "NotAllowedError"]]) {
    const broken = device(t, { sheet });
    assert.equal(await broken.save(), true);
    assert.deepEqual(broken.seen.downloads, ["crew.pdf"]);
  }
});
