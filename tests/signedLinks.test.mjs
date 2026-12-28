import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const address = "https://example.supabase.co";
const owner = "50000000-0000-4000-8000-000000000005";
const other = "60000000-0000-4000-8000-000000000006";

/**
 * A storage without the `missing` files, and what BlueDeck asks it for. A
 * `silent` one takes the question and never answers.
 */
function storage(t, { missing = [], broken = [], silent = [] } = {}) {
  t.mock.method(console, "error", () => {});
  const asked = [];
  const noted = [];
  const client = {
    storage: {
      from: (bucket) => ({
        async createSignedUrls(paths, seconds) {
          asked.push({ bucket, paths, seconds });
          if (silent.includes(bucket)) return new Promise(() => {});
          if (broken.includes(bucket)) {
            return { data: null, error: { status: 503, message: "Busy" } };
          }
          return {
            data: paths.map((path) =>
              missing.includes(path)
                ? { path, signedUrl: null, error: "Not found" }
                : { path, signedUrl: `${bucket}:${path}`, error: null },
            ),
            error: null,
          };
        },
      }),
    },
  };
  const links = loadModule("app/lib/signedLinksServer.ts", {
    "app/lib/siteErrorStore.ts": {
      saveSiteError: async (side, { place, message }) =>
        noted.push(`${place}: ${message}`),
    },
  });
  return { ...links, client, asked, noted };
}

test("every record gets the link to its own file", async (t) => {
  const { resolvePrivateStorageUrls, client, asked, noted } = storage(t, {
    missing: [`${owner}/gone.pdf`],
  });
  const document = (value, bucket = "documents") => ({
    value,
    defaultBucket: bucket,
    allowedBuckets: ["documents", "yacht-documents"],
    expectedPathOwner: owner,
  });
  const links = await resolvePrivateStorageUrls(
    client,
    [
      document(`${owner}/a.pdf`),
      document(null),
      document(`${owner}/gone.pdf`),
      // How the first version of the site has stored it.
      document(
        `${address}/storage/v1/object/public/yacht-documents/${owner}/b.pdf`,
      ),
      document(`${owner}/a.pdf`),
      document(`${other}/a.pdf`),
      document(`${owner}/../${other}/a.pdf`),
      document(`https://attacker.example/storage/v1/object/public/a/b.pdf`),
    ],
    address,
  );
  assert.deepEqual(links, [
    `documents:${owner}/a.pdf`,
    "",
    "",
    `yacht-documents:${owner}/b.pdf`,
    `documents:${owner}/a.pdf`,
    "",
    "",
    "",
  ]);
  // Each file is asked for once.
  assert.deepEqual(
    asked.map(({ bucket, paths }) => [bucket, paths.length]),
    [
      ["documents", 2],
      ["yacht-documents", 1],
    ],
  );
  assert.deepEqual(noted, []);
});

test("photos belong to the people who are asked for", async (t) => {
  const { signCrewPortfolioReferences, signCrewPortfolioReference, ...rest } =
    storage(t);
  const values = Array.from({ length: 150 }, (_, i) => `${owner}/${i}.jpg`);
  const links = await signCrewPortfolioReferences(
    rest.client,
    [...values, `${other}/a.jpg`],
    [owner],
    address,
  );
  assert.equal(links.filter(Boolean).length, 150);
  assert.equal(links.at(-1), "");
  assert.deepEqual(
    rest.asked.map(({ paths }) => paths.length),
    [100, 50],
  );
  const link = await signCrewPortfolioReference(
    rest.client,
    `${other}/a.jpg`,
    [],
    address,
    300,
  );
  assert.equal(link, `crew-portfolio:${other}/a.jpg`);
  assert.equal(rest.asked.at(-1).seconds, 300);
});

test("without the storage the page still opens, and it is written down", async (t) => {
  const { resolvePrivateStorageUrls, client, noted } = storage(t, {
    broken: ["documents"],
  });
  const links = await resolvePrivateStorageUrls(
    client,
    ["documents", "yacht-documents"].map((bucket) => ({
      value: `${owner}/a.pdf`,
      defaultBucket: bucket,
      allowedBuckets: [bucket],
    })),
    address,
  );
  assert.deepEqual(links, ["", `yacht-documents:${owner}/a.pdf`]);
  assert.deepEqual(noted, ["files: links_not_made (503)"]);
});

test("a storage that does not answer holds nobody up", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { signCrewPortfolioReference, client, noted } = storage(t, {
    silent: ["crew-portfolio"],
  });
  const asked = signCrewPortfolioReference(
    client,
    `${owner}/me.jpg`,
    [owner],
    address,
  );
  t.mock.timers.tick(4_000);
  assert.equal(await asked, "");
  assert.deepEqual(noted, ["files: links_not_made"]);
});
