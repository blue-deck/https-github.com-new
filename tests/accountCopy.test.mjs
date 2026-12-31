import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { crc32 } from "node:zlib";
import { buttons, drawing, readable } from "./helpers/drawing.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const member = "11111111-1111-4111-8111-111111111111";
const profile = "22222222-2222-4222-8222-222222222222";
const stored = (bucket, path) => ({ bucket, path });

/** What the database hands out about a member. */
const everything = () => ({
  account: { name: "Çağla Kaya", type: "captain", photo: null },
  profile: {
    name: "Çağla Kaya",
    summary: "<b>Deck</b> & more",
    photo: stored("crew-portfolio", `${profile}/me.JPG`),
  },
  experiences: [
    {
      yacht: "S/Y Meltem",
      yachtType: "Sailing yacht",
      yachtSize: "28 m",
      description: "Night watches",
    },
    { yacht: "Mavi Otel", yachtType: "__BLUDECK_OTHER_WORK__" },
  ],
  documents: [
    {
      name: "STCW Basic Safety Training",
      noExpiry: false,
      file: stored("crew-documents", `${profile}/stcw.pdf`),
    },
    { name: "Passport", noExpiry: true, file: null },
  ],
  photos: [{ title: null, file: stored("crew-portfolio", `${profile}/1.jpg`) }],
  work: [
    {
      title: "Sintine pompası",
      yacht: "M/Y Deniz",
      place: "Engine room",
      status: "waiting",
      addedAt: "2026-12-30T09:00:00Z",
    },
  ],
  yachtPhotos: [
    {
      title: "Sintine pompası",
      yacht: "M/Y Deniz",
      addedAt: "2026-12-30T09:00:00Z",
      file: stored("yacht-records", `${profile}/${member}.webp`),
    },
  ],
  olderRecords: [
    { title: "Eski kayıt", description: "2026", at: "2026-11-02T09:00:00Z" },
  ],
  messagesToBlueDeck: [{ topic: "account", message: "Merhaba" }],
  conversations: [
    {
      with: "Mert Işık",
      about: { kind: "yacht", id: profile, name: "M/Y Deniz", own: false },
      messages: [
        { mine: true, text: "Ne zaman?", at: "2026-12-20T09:00:00Z" },
        { mine: false, text: "Yarın <i>09:00</i>", at: "2026-12-20T09:05:00Z" },
        { mine: true, text: "2027-01-05", at: "2026-12-20T09:06:00Z" },
        { mine: false, text: "2027-13-45", at: "2026-12-20T09:07:00Z" },
      ],
    },
  ],
  blockedPeople: [
    {
      id: profile,
      since: "2026-12-21T09:00:00Z",
      knownAs: { kind: "person", name: "Kaan Demir" },
    },
  ],
  reports: [
    {
      reported: "conversation",
      reason: "fraud",
      notes: "Para istedi",
      status: "open",
      sentAt: "2026-12-21T09:00:00Z",
    },
  ],
  notificationSettings: {
    language: "tr",
    topicsOff: ["yacht"],
    byEmail: false,
  },
  devices: [
    {
      language: "tr",
      since: "2026-12-22T09:00:00Z",
      lastSeenAt: "2026-12-23T09:00:00Z",
    },
  ],
  notifications: [
    {
      kind: "crew_invited",
      facts: { name: "Kaan Demir", yacht: "M/Y Deniz", position: "Chef" },
      at: "2026-12-22T09:00:00Z",
      readAt: null,
    },
    {
      kind: "checklist_assigned",
      facts: { title: "Güverte", yacht: "M/Y Deniz" },
      at: "2026-12-22T09:00:00Z",
      readAt: "2026-12-24T09:00:00Z",
    },
  ],
});

function api(answer) {
  const database = fakeDatabase({}, { onRpc: () => answer });
  return {
    database,
    ...loadModule("app/api/account/export/route.ts", signedInMocks(database)),
  };
}

test("a member gets everything about them, with links to the files", async () => {
  const route = api({ data: everything(), error: null });
  const response = await route.GET(memberRequest("GET", { userId: member }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  // Only ever the person who asks.
  assert.deepEqual(route.database.rpcs, [
    { name: "bluedeck_export_account", args: { p_user_id: member } },
  ]);

  const copy = await response.json();
  assert.deepEqual(copy.profile.photo, {
    url: `https://signed.example/crew-portfolio/${profile}/me.JPG`,
    extension: "jpg",
  });
  assert.equal(copy.documents[1].file, null);
  assert.equal(copy.photos[0].file.extension, "jpg");
  // Nothing in it is written in a form only the site can read.
  assert.doesNotMatch(JSON.stringify(copy), /__BLUDECK|"bucket"/);
  assert.deepEqual(copy.experiences[0], {
    yacht: "S/Y Meltem",
    yachtType: "Sailing yacht",
    yachtSize: "28 m",
    description: "Night watches",
  });
  assert.equal(copy.experiences[1].workplace, "Mavi Otel");
  assert.equal(copy.experiences[1].yachtType, null);
  assert.deepEqual(copy.conversations[0], {
    person: "Mert Işık",
    yacht: "M/Y Deniz",
    messages: [
      { writtenBy: "me", message: "Ne zaman?", sentAt: "2026-12-20T09:00:00Z" },
      {
        writtenBy: "Mert Işık",
        message: "Yarın <i>09:00</i>",
        sentAt: "2026-12-20T09:05:00Z",
      },
      {
        writtenBy: "me",
        message: "2027-01-05",
        sentAt: "2026-12-20T09:06:00Z",
      },
      {
        writtenBy: "Mert Işık",
        message: "2027-13-45",
        sentAt: "2026-12-20T09:07:00Z",
      },
    ],
  });
  assert.deepEqual(copy.blockedPeople, [
    { person: "Kaan Demir", since: "2026-12-21T09:00:00Z" },
  ]);
});

test("nobody else gets a copy, and a failure says nothing about the database", async (t) => {
  const visitor = api({ data: everything(), error: null });
  assert.equal((await visitor.GET(memberRequest("GET"))).status, 401);
  assert.deepEqual(visitor.database.rpcs, []);

  t.mock.method(console, "error", () => {});
  for (const answer of [
    { data: null, error: { code: "XX000", message: "Private details" } },
    { data: null, error: null },
  ]) {
    const response = await api(answer).GET(
      memberRequest("GET", { userId: member }),
    );
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /Private/);
  }
});

const bytes = (text) => new TextEncoder().encode(text);

/** Reads an archive the way a program does: from its directory at the end. */
async function unpack(archive) {
  const data = Buffer.from(await archive.arrayBuffer());
  const end = data.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const files = new Map();
  let at = data.readUInt32LE(end + 16);
  for (let left = data.readUInt16LE(end + 10); left > 0; left -= 1) {
    assert.equal(data.readUInt32LE(at), 0x02014b50);
    // The names are said to be UTF-8, or Turkish letters break.
    assert.equal(data.readUInt16LE(at + 8) & 0x0800, 0x0800);
    const size = data.readUInt32LE(at + 24);
    const nameLength = data.readUInt16LE(at + 28);
    const name = data.toString("utf8", at + 46, at + 46 + nameLength);
    const local = data.readUInt32LE(at + 42);
    assert.equal(data.readUInt32LE(local), 0x04034b50);
    assert.equal(
      data.toString("utf8", local + 30, local + 30 + nameLength),
      name,
    );
    const start = local + 30 + nameLength + data.readUInt16LE(local + 28);
    const content = data.subarray(start, start + size);
    assert.equal(data.readUInt32LE(at + 16), crc32(content), name);
    files.set(name, content);
    at += 46 + nameLength;
  }
  assert.equal(at, end);
  return files;
}

test("the archive opens in every program", async () => {
  const { startZip } = loadModule("app/lib/zipArchive.ts");
  const zip = startZip();
  const day = new Date(2026, 11, 27, 9, 30, 20);
  zip.add("fotoğraflar/01 Işıl.jpg", bytes("photo"), day);
  zip.add("empty.txt", bytes(""), day);
  const archive = zip.finish();
  assert.equal(archive.type, "application/zip");
  const files = await unpack(archive);
  assert.deepEqual([...files.keys()], ["fotoğraflar/01 Işıl.jpg", "empty.txt"]);
  assert.equal(files.get("fotoğraflar/01 Işıl.jpg").toString(), "photo");
  assert.equal((await unpack(startZip().finish())).size, 0);

  // The judgement of a program of the system, where it has one.
  const folder = mkdtempSync(join(tmpdir(), "bluedeck-zip-"));
  try {
    const file = join(folder, "test.zip");
    writeFileSync(file, Buffer.from(await archive.arrayBuffer()));
    const result = spawnSync("unzip", ["-o", "-q", file, "-d", folder]);
    if (!result.error) {
      assert.equal(result.status, 0, String(result.stderr));
      assert.equal(
        readFileSync(join(folder, "fotoğraflar/01 Işıl.jpg"), "utf8"),
        "photo",
      );
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** Packs a copy; `unreachable` names a file that cannot be fetched. */
async function pack(t, language, unreachable = "nothing") {
  const { packAccountCopy } = loadModule("app/[lang]/settings/accountCopy.ts");
  const file = (name, extension) => ({
    url: `https://signed.example/${name}`,
    extension,
  });
  t.mock.method(globalThis, "fetch", async (url) =>
    url.endsWith(unreachable)
      ? new Response("", { status: 404 })
      : new Response(url.split("/").pop()),
  );
  const steps = [];
  const packed = await packAccountCopy(
    {
      account: { name: "Çağla Kaya", photo: null },
      profile: { name: "Çağla Kaya", photo: file("me", "jpg") },
      photos: [{ title: null, file: file("one", "jpg") }],
      documents: [
        { name: "STCW / Basic", file: file("stcw", "pdf") },
        { name: "../../evil", file: file("evil", "") },
      ],
      yachts: [
        {
          name: "M/Y Işıl",
          photo: file("yacht", "webp"),
          documents: [{ name: "Sigorta", file: file("paper", "pdf") }],
        },
      ],
      yachtPhotos: [{ title: "Pompa", file: file("pump", "webp") }],
    },
    language,
    (done, total) => steps.push([done, total]),
  );
  return { ...packed, steps, files: await unpack(packed.archive) };
}

test("every file of the copy says what it is", async (t) => {
  const { files, fileName, missing, steps } = await pack(t, "tr");
  assert.match(fileName, /^bluedeck-verilerim-\d{4}-\d{2}-\d{2}\.zip$/);
  assert.equal(missing, 0);
  assert.deepEqual([...files.keys()].sort(), [
    "Beni aç.html",
    "belgeler/01 STCW Basic.pdf",
    "belgeler/02 evil",
    "bluedeck.json",
    "fotoğraflar/01 Çağla Kaya.jpg",
    "fotoğraflar/02.jpg",
    "yatlar/01 M Y Işıl.webp",
    "yatlar/02 Sigorta.pdf",
    "yatlar/03 Pompa.webp",
  ]);
  assert.equal(files.get("belgeler/01 STCW Basic.pdf").toString(), "stcw");
  assert.deepEqual(steps[0], [0, 7]);
  assert.deepEqual(steps.at(-1), [7, 7]);

  // The links of the server end after an hour and are of no use in a copy.
  const data = files.get("bluedeck.json").toString();
  assert.doesNotMatch(data, /signed\.example/);
  assert.equal(
    JSON.parse(data).yachts[0].documents[0].file,
    "yatlar/02 Sigorta.pdf",
  );
  assert.match(
    files.get("Beni aç.html").toString(),
    /href="belgeler\/01%20STCW%20Basic\.pdf"/,
  );
});

test("a file that cannot be fetched is counted, not hidden", async (t) => {
  const { files, missing } = await pack(t, "en", "stcw");
  assert.equal(missing, 1);
  assert.equal(files.has("documents/01 STCW Basic.pdf"), false);
  assert.equal(files.has("documents/02 evil"), true);
  const data = JSON.parse(files.get("bluedeck.json").toString());
  assert.equal(data.documents[0].file, null);
  assert.doesNotMatch(files.get("Open me.html").toString(), /01%20STCW/);
});

test("the page in the copy reads like the site and runs no code", async () => {
  const { accountCopyPage } = loadModule("app/[lang]/settings/accountCopyPage.ts");
  const { loadAccountCopy } = loadModule("app/lib/accountCopyServer.ts");
  const data = await loadAccountCopy(
    fakeDatabase({}, { onRpc: () => ({ data: everything(), error: null }) }),
    member,
  );
  data.photos[0].file = "fotoğraflar/01.jpg";
  const day = new Date(2026, 11, 27, 9, 30);

  const html = accountCopyPage(data, "tr", day);
  const page = readable(html.replace(/&lt;/g, "‹").replace(/&gt;/g, "›"));
  assert.match(page, /Kopyanın tarihi: 27 Aralık 2026 09:30/);
  assert.match(page, /Hesap Çağla Kaya Tür Kaptan/);
  assert.match(page, /S\/Y Meltem Yat türü Yelkenli yat Yat boyu 28 m/);
  assert.match(page, /Belgeler STCW temel güvenlik eğitimi/);
  assert.match(page, /BlueDeck’e mesajlarınız Hesabım Mesaj Merhaba/);
  assert.match(
    page,
    /Eklediğiniz arızalar ve işler Sintine pompası Yat M\/Y Deniz Yer Makine dairesi Durum Bekliyor/,
  );
  assert.match(page, /Mesajlaşmalar Mert Işık Yat M\/Y Deniz .*Siz Mesaj Ne zam/);
  assert.match(page, /Yarın ‹i›09:00‹\/i›/);
  assert.match(
    page,
    /Bildirim ayarları Dil Türkçe E-posta ile Hayır Kapatılan konular Yat ve /,
  );
  assert.match(page, /Bildirim alan cihazlar Dil Türkçe .*Son kullanım 23 Ara/);
  assert.match(
    page,
    /Bildirimler Yata davet edildiniz Açıklama Kaan Demir .*M\/Y Deniz, Şef\./,
  );
  assert.match(page, /Yeni kontrol listesi .*Görülme 24 Aralık 2026/);
  // A date that was written into a message stays as it was written.
  assert.match(page, /Mesaj 2027-01-05 /);
  assert.match(page, /Mesaj 2027-13-45 /);
  assert.match(page, /Engellediğiniz kişiler Kaan Demir Başlangıç 21 Aralık 2026/);
  assert.match(page, /Şikâyetleriniz Mesajlaşma Neden Dolandırıcılık/);
  assert.match(html, /<img src="foto%C4%9Fraflar\/01\.jpg"/);
  // What is kept of features that are gone belongs to the member as well.
  assert.match(page, /Artık bulunmayan özelliklere ait kayıtlar Eski kayıt /);
  // Said only where it is so.
  assert.equal(page.match(/Süresiz/g).length, 1);
  // What a member wrote stays text.
  assert.match(html, /&lt;b&gt;Deck&lt;\/b&gt; &amp; more/);
  assert.doesNotMatch(html, /<script|<b>|https?:\/\//);

  assert.match(
    readable(accountCopyPage(data, "en", day)),
    /This copy was made on 27 December 2026 at 09:30/,
  );
});

test("the window says how far the copy is", () => {
  const show = (state, language = "tr") =>
    drawing({ language }).draw(
      "app/[lang]/settings/AccountCopyDialog.tsx",
      "AccountCopyDialog",
      { state, onStart() {}, onSave() {}, onClose() {} },
    );
  const save = (html) =>
    html.match(/<button[^>]*>(?:(?!<\/button>).)*Kaydet/s)[0];

  const busy = show({ step: "collecting", done: 2, total: 9 });
  assert.match(readable(busy), /9 dosyadan 2 tanesi/);
  assert.match(save(busy), /disabled/);

  const archive = new Blob([new Uint8Array(1.5 * 1024 * 1024)]);
  const ready = show({ step: "ready", archive, fileName: "a.zip", missing: 0 });
  assert.match(readable(ready), /Dosyanız hazır \(1,5 MB\)/);
  assert.doesNotMatch(save(ready), /disabled/);
  assert.ok(!buttons(ready).includes("Yeniden dene"));

  const partly = show({
    step: "ready",
    archive,
    fileName: "a.zip",
    missing: 2,
  });
  assert.match(readable(partly), /2 dosya alınamadı/);
  assert.ok(buttons(partly).includes("Yeniden dene"));

  const failed = show({
    step: "failed",
    message: "Your data could not be collected. Please try again.",
  });
  assert.match(readable(failed), /Verileriniz toplanamadı/);
});
