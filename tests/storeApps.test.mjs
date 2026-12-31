import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";
import { pageAddresses, pageExists } from "./helpers/pages.mjs";

const { appPages } = loadModule("app/lib/storeApps.ts");
const { languageRewrites } = loadModule("app/lib/languageAddresses.ts");
const team = "TEAM123456";
const mark = Array(32).fill("AB").join(":");

/** What a phone finds at one of the two addresses it looks at. */
function wellKnown(name, known = {}) {
  return loadModule(`app/.well-known/${name}/route.ts`, {
    "app/lib/storeApps.ts": {
      appId: "app.bluedeck",
      appPages,
      appleTeamId: team,
      androidCertificates: [mark],
      ...known,
    },
  }).GET();
}

test("links to these pages open in the app", async () => {
  for (const page of appPages) {
    const leads = pageAddresses.some(
      (address) => address === page || address.startsWith(`${page}/`),
    );
    assert.ok(leads, `${page} is a page`);
  }
  // An invitation above all; what everybody can read stays in the browser.
  for (const page of ["/invitations", "/auth/confirm", "/dashboard"]) {
    assert.ok(appPages.includes(page), page);
  }
  for (const page of ["/", "/admin", "/blog", "/privacy", "/support"]) {
    assert.ok(pageExists(page), page);
    assert.ok(!appPages.includes(page), page);
  }

  const answer = wellKnown("apple-app-site-association");
  assert.equal(answer.headers.get("content-type"), "application/json");
  const { applinks, webcredentials } = await answer.json();
  const [{ appIDs, components }] = applinks.details;
  assert.deepEqual(appIDs, [`${team}.app.bluedeck`]);
  assert.deepEqual(webcredentials.apps, appIDs);
  const parts = components.map((part) => part["/"]);
  assert.ok(parts.includes("/invitations/*"));
  assert.ok(parts.every((part) => !part.startsWith("/api")));
});

test("an Android phone learns who made the app", async () => {
  const [{ relation, target }] = await wellKnown("assetlinks.json").json();
  assert.ok(relation.includes("delegate_permission/common.handle_all_urls"));
  assert.deepEqual(target, {
    namespace: "android_app",
    package_name: "app.bluedeck",
    sha256_cert_fingerprints: [mark],
  });
});

test("without an account at Apple or Google there is nothing to find", () => {
  assert.equal(
    wellKnown("apple-app-site-association", { appleTeamId: "" }).status,
    404,
  );
  assert.equal(
    wellKnown("assetlinks.json", { androidCertificates: [] }).status,
    404,
  );
});

test("phones reach these addresses without a detour", () => {
  const { beforeFiles } = languageRewrites();
  for (const address of [
    "/.well-known/apple-app-site-association",
    "/.well-known/assetlinks.json",
  ]) {
    for (const { source } of beforeFiles) {
      const pattern = source.match(/^\/:path\((.+)\)$/)?.[1];
      if (!pattern) continue;
      assert.doesNotMatch(address.slice(1), new RegExp(`^${pattern}$`));
    }
  }
});
