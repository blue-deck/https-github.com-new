import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { settle } from "./helpers/device.mjs";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { fileBehind, hoursOf, meaningOf, picture } from "./helpers/photos.mjs";

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

const elif = "10000000-0000-4000-8000-000000000001";
const mert = "20000000-0000-4000-8000-000000000002";
const file = `${elif}/deck.jpg`;
const { crewPhotoLink, openPhotoLink, photoLink } = loadModule(
  "app/lib/photoLinksServer.ts",
);
const { photoInSize } = loadModule("app/lib/photoSizes.ts");
const { BLUEDECK_SUPABASE_URL } = loadModule("app/lib/supabaseConfig.ts");
const clock = (t, moment) => {
  const now = { value: Date.parse(moment) };
  t.mock.method(Date, "now", () => now.value);
  return (hours) => (now.value += hours * 3_600_000);
};

test("a link shows one photo and says nothing about it", () => {
  const link = photoLink("crew-portfolio", file);
  assert.match(link, /^\/api\/photos\/[\w-]{100,300}$/);
  assert.equal(fileBehind(link), `crew-portfolio/${file}`);
  assert.equal(meaningOf(link).open, false);
  assert.equal(
    meaningOf(photoLink("task-photos", file, { open: true })).open,
    true,
  );

  const inside = Buffer.from(link.split("/").pop(), "base64url");
  for (const word of [elif, "deck", "crew-portfolio"]) {
    assert.equal(inside.includes(word), false, word);
  }
  // Two photos have nothing in common, not even with the same beginning.
  const other = photoLink("crew-portfolio", `${elif}/deck.png`);
  assert.notEqual(other.slice(0, 30), link.slice(0, 30));
});

test("nobody can make a link or change one", () => {
  const link = photoLink("crew-portfolio", file).split("/").pop();
  for (let at = 0; at < link.length - 1; at += 7) {
    const changed =
      link.slice(0, at) + (link[at] === "A" ? "B" : "A") + link.slice(at + 1);
    assert.equal(openPhotoLink(changed), null, String(at));
  }
  for (const wrong of ["", "x", "A".repeat(200), `${link}A`, link.slice(4)]) {
    assert.equal(openPhotoLink(wrong), null, wrong.slice(0, 20));
  }

  // Another site, or this one with a new secret, does not know it.
  process.env.SUPABASE_SERVICE_ROLE_KEY = "another secret";
  assert.equal(openPhotoLink(link), null);
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
  assert.equal(openPhotoLink(link), null);
  assert.equal(photoLink("crew-portfolio", file), "");
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  assert.ok(openPhotoLink(link));
});

test("a photo keeps its link for half a day, and the link ends", (t) => {
  const later = clock(t, "2026-12-28T00:00:00Z");
  const usual = () => photoLink("yacht-photos", file);
  const first = usual();
  assert.equal(hoursOf(first), 24);
  later(11.9);
  assert.equal(usual(), first);
  later(0.1);
  assert.notEqual(usual(), first);
  later(11.9);
  assert.ok(meaningOf(first));
  later(0.1);
  assert.equal(meaningOf(first), null);

  // The right to see somebody's CV can end any time.
  const brief = photoLink("crew-portfolio", file, { brief: true });
  assert.equal(hoursOf(brief), 2);
  later(0.9);
  assert.equal(photoLink("crew-portfolio", file, { brief: true }), brief);
  later(1.1);
  assert.equal(meaningOf(brief), null);
});

test("only a photo from the folder of its owner gets a link", () => {
  assert.equal(
    fileBehind(crewPhotoLink(file, [mert, elif])),
    `crew-portfolio/${file}`,
  );
  // An address from the early days of BlueDeck.
  assert.equal(
    fileBehind(
      crewPhotoLink(
        `${BLUEDECK_SUPABASE_URL}/storage/v1/object/public/crew-portfolio/${file}`,
        [elif],
      ),
    ),
    `crew-portfolio/${file}`,
  );
  for (const [value, owners] of [
    [file, [mert]],
    [file, []],
    [file, [null, ""]],
    ["", [elif]],
    [null, [elif]],
    [`${elif}/../${mert}/deck.jpg`, [elif]],
    ["https://elsewhere.example/a.jpg", [elif]],
  ]) {
    assert.equal(crewPhotoLink(value, owners), "", String(value));
  }
});

test("a page asks for the size it needs", () => {
  const link = photoLink("crew-portfolio", file);
  assert.equal(photoInSize(link, "small"), `${link}?size=small`);
  assert.equal(
    photoInSize(photoInSize(link, "small"), "large"),
    `${link}?size=large`,
  );
  // One that is still on this device, and none at all.
  assert.equal(
    photoInSize("blob:https://site/1", "small"),
    "blob:https://site/1",
  );
  assert.equal(photoInSize("", "small"), "");
});

/** Asks for a photo the way a browser does. */
async function show(
  t,
  {
    link = photoLink("crew-portfolio", file),
    query = "?size=small",
    stored = picture(1200, 900).jpeg(),
    error = null,
    limit = { allowed: true },
  } = {},
) {
  t.mock.method(console, "error", () => {});
  const asked = [];
  const noted = [];
  const { GET } = loadModule("app/api/photos/[link]/route.ts", {
    sharp,
    "@supabase/supabase-js": {
      createClient: () => ({
        storage: {
          from: (bucket) => ({
            async download(path, options, { signal }) {
              assert.ok(signal instanceof AbortSignal);
              asked.push(`${bucket}/${path}`);
              return error
                ? { data: null, error }
                : { data: new Blob([await stored.toBuffer()]), error: null };
            },
          }),
        },
      }),
    },
    "app/lib/requestRateLimitServer.ts": {
      consumeRequestRateLimit: () => limit,
    },
    "app/lib/siteErrorStore.ts": {
      saveSiteError: async (side, { place, message }) =>
        noted.push(`${place}: ${message}`),
    },
  });
  const response = await GET(
    new Request(`https://www.bluedeck.app${link}${query}`),
    { params: Promise.resolve({ link: link.split("/").pop() }) },
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  const image = bytes.length ? await sharp(bytes).metadata() : null;
  return {
    status: response.status,
    size: image && [image.width, image.height],
    image,
    cache: response.headers.get("cache-control"),
    header: (name) => response.headers.get(name),
    asked,
    noted,
  };
}

test("a photo comes in the size of its place", async (t) => {
  for (const [query, size] of [
    ["?size=small", [256, 256]],
    ["?size=medium", [960, 720]],
    ["?size=large", [1200, 900]],
  ]) {
    const shown = await show(t, { query });
    assert.deepEqual([shown.status, shown.size], [200, size], query);
    assert.equal(shown.image.format, "webp");
    assert.equal(shown.header("content-type"), "image/webp");
    assert.deepEqual(shown.asked, [`crew-portfolio/${file}`]);
    assert.deepEqual(shown.noted, []);
  }
  const wide = await show(t, {
    query: "?size=large",
    stored: picture(4000, 1000).png(),
  });
  assert.deepEqual(wide.size, [1920, 480]);
});

test("a browser keeps a photo, and only an open one is kept on the way", async (t) => {
  clock(t, "2026-12-28T06:00:00Z");
  const mine = await show(t);
  assert.equal(mine.cache, "private, max-age=604800, immutable");
  const everybodys = await show(t, {
    link: photoLink("crew-portfolio", file, { open: true }),
  });
  // Not for longer than its link works.
  assert.equal(
    everybodys.cache,
    `public, max-age=604800, s-maxage=${18 * 3600}, immutable`,
  );
  for (const shown of [mine, everybodys]) {
    assert.equal(shown.header("cross-origin-resource-policy"), "same-origin");
  }
});

test("a photo loses what a camera hides in it", async (t) => {
  const plain = await picture(400, 200).jpeg().toBuffer();
  const located = await sharp(plain)
    .withExif({
      IFD0: { Model: "SecretCamera" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 2/1 0/1" },
    })
    .withMetadata({ orientation: 6 })
    .toBuffer();
  assert.ok((await sharp(located).metadata()).exif);
  const stored = { toBuffer: async () => located };
  const { image, size } = await show(t, { query: "?size=medium", stored });
  assert.deepEqual(
    [image.exif, image.xmp, image.iptc, image.orientation],
    [undefined, undefined, undefined, undefined],
  );
  // It was lying on its side; now it stands without a note that says so.
  assert.deepEqual(size, [200, 400]);
});

test("nothing is shown without a good link and a known size", async (t) => {
  const link = photoLink("crew-portfolio", file);
  for (const options of [
    { link: `${link}A` },
    { link: "/api/photos/../crew-portfolio" },
    { query: "" },
    { query: "?size=huge" },
    { query: "?size=small&again=1" },
    { query: "?w=60" },
  ]) {
    const { status, cache, asked, noted } = await show(t, options);
    assert.deepEqual(
      [status, cache, asked, noted],
      [404, "no-store", [], []],
      JSON.stringify(options),
    );
  }
  const often = await show(t, {
    limit: { allowed: false, retryAfterSeconds: 9 },
  });
  assert.deepEqual([often.status, often.header("retry-after")], [429, "9"]);
});

test("a photo that is gone is no fault, a silent storage is one", async (t) => {
  for (const options of [
    { error: { status: 400, message: "Object not found" } },
    { error: { status: 404, message: "Object not found" } },
    { stored: { toBuffer: async () => Buffer.from("no photo at all") } },
  ]) {
    const gone = await show(t, options);
    assert.deepEqual([gone.status, gone.cache], [404, "no-store"]);
    assert.deepEqual(gone.noted, []);
  }
  const silent = await show(t, {
    error: { status: 503, message: "Busy" },
  });
  assert.deepEqual([silent.status, silent.cache], [502, "no-store"]);
  assert.deepEqual(silent.noted, ["photos: not_delivered (503)"]);
});

test("a lost photo is asked for again until it comes", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const before = { window: globalThis.window, Image: globalThis.Image };
  t.after(() => Object.assign(globalThis, before));
  const events = new EventTarget();
  globalThis.window = Object.assign(events, { setTimeout, clearTimeout });
  const tries = [];
  globalThis.Image = class {
    set src(address) {
      tries.push({ address, comes: () => this.onload() });
    }
  };

  const { react, show: draw } = stage();
  const { usePhoto } = loadModule("app/components/ui/Photo.tsx", { react });
  const link = photoLink("crew-portfolio", file);
  const small = `${link}?size=small`;
  const photo = draw(() => usePhoto(link, "small"));
  assert.equal(photo.now.link, small);
  photo.now.onError();
  await settle();
  assert.equal(photo.now.link, "");
  assert.deepEqual(tries, []);

  t.mock.timers.tick(8_000);
  events.dispatchEvent(new Event("online"));
  assert.deepEqual(
    tries.map(({ address }) => address),
    [small, small],
  );
  // The initials stay until there is something to see.
  assert.equal(photo.now.link, "");
  tries[1].comes();
  await settle();
  assert.equal(photo.now.link, small);
  events.dispatchEvent(new Event("online"));
  assert.equal(tries.length, 2);
  photo.leave();
});
