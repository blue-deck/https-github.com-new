import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

// The apps in mobile/ are built on other machines, but what they share with
// the site is checked here, with every change of either.

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const { appId, appPages } = loadModule("app/lib/storeApps.ts");
const project = read("mobile/ios/BlueDeck.xcodeproj/project.pbxproj");
const plist = read("mobile/ios/BlueDeck/Info.plist");
const manifest = read("mobile/android/app/src/main/AndroidManifest.xml");
const gradle = read("mobile/android/app/build.gradle.kts");
const all = (text, pattern) =>
  [...text.matchAll(pattern)].map(([, one]) => one);

test("both apps have the name the site knows them by", () => {
  const names = new Set(all(project, /PRODUCT_BUNDLE_IDENTIFIER = ([\w.]+);/g));
  assert.deepEqual([...names], [appId, `${appId}.news`, `${appId}.trials`]);
  assert.match(gradle, new RegExp(`applicationId = "${appId}"`));
  // And the same number: whoever writes to us says which one they have.
  const [version, ...others] = new Set([
    ...all(project, /MARKETING_VERSION = ([\d.]+);/g),
    ...all(gradle, /versionName = "([\d.]+)"/g),
  ]);
  assert.ok(version);
  assert.deepEqual(others, []);
});

test("both apps take over the same links as the site says", () => {
  assert.deepEqual(
    all(manifest, /android:pathPrefix="([^"]+)"/g).sort(),
    [...appPages].sort(),
  );
  // Links are one thing. For the notifications the app has to speak for the
  // whole site, otherwise they come in the name of Chrome.
  const [links, wholeSite, ...more] = [
    ...manifest.matchAll(/<intent-filter[\s\S]*?<\/intent-filter>/g),
  ]
    .map(([filter]) => filter)
    .filter((filter) => filter.includes('android:host="www.bluedeck.app"'));
  assert.match(links, /android:autoVerify="true"/);
  assert.match(links, /category\.BROWSABLE/);
  assert.doesNotMatch(wholeSite, /android:path|category\.BROWSABLE/);
  assert.deepEqual(more, []);
  const rights = read("mobile/ios/BlueDeck/BlueDeck.entitlements");
  for (const service of ["applinks", "webcredentials"]) {
    assert.ok(rights.includes(`<string>${service}:www.bluedeck.app</string>`));
  }
});

test("the app for iPhone answers everything a page can ask", () => {
  const page = read("app/lib/appShell.ts");
  const asked = all(
    page.slice(page.indexOf("type Answers"), page.indexOf("export type")),
    /^ {2}(\w+): \{ with/gm,
  );
  assert.ok(asked.length >= 7, asked.join());
  const questions = read("mobile/ios/BlueDeck/Questions.swift");
  const answered = all(questions, /case "(\w+)":/g);
  assert.deepEqual(answered.sort(), asked.sort());
  // Only BlueDeck itself, never something that is shown inside of a page.
  const [guard] = questions.match(/guard message\.frameInfo[\s\S]*?else/) || [];
  assert.match(guard, /frameInfo\.isMainFrame/);
  assert.match(guard, /Site\.owns\(message\.frameInfo\.securityOrigin\)/);
});

test("no page asks with a window of the browser", () => {
  // The app for iPhone does not show them; see confirmAction instead.
  const pages = globSync("app/**/*.{ts,tsx}", { cwd: root });
  assert.ok(pages.length > 100);
  for (const path of pages) {
    assert.doesNotMatch(
      read(path),
      /(?<![\w.])(?:window\.)?(?:alert|confirm|prompt)\(/,
      path,
    );
  }
});

test("the app and the part that opens its notifications share the keys", () => {
  const news = read("mobile/ios/News/Info.plist");
  assert.match(news, /<string>com\.apple\.usernotifications\.service</);
  const [name] = all(news, /<string>\$\(PRODUCT_MODULE_NAME\)\.(\w+)</g);
  assert.ok(
    read(`mobile/ios/News/${name}.swift`).includes(
      `class ${name}: UNNotificationServiceExtension`,
    ),
  );
  const groups = ["BlueDeck/BlueDeck", "News/News"].map((path) =>
    all(
      read(`mobile/ios/${path}.entitlements`),
      /<key>keychain-access-groups<\/key>\s*<array>\s*<string>([^<]+)</g,
    ),
  );
  assert.equal(groups[0].length, 1);
  assert.deepEqual(groups[0], groups[1]);
});

test("without this setting an iPhone keeps nothing for later", () => {
  // Pages without a connection, and a login that is not cleared after a week.
  assert.match(
    plist,
    /<key>WKAppBoundDomains<\/key>\s*<array>\s*<string>bluedeck\.app<\/string>/,
  );
  assert.match(
    read("mobile/ios/BlueDeck/SiteViewController.swift"),
    /limitsNavigationsToAppBoundDomains = true/,
  );
});

test("what an app asks for is explained in both languages", () => {
  const texts = JSON.parse(read("mobile/ios/BlueDeck/InfoPlist.xcstrings"));
  const asked = all(plist, /<key>(NS\w+UsageDescription)<\/key>/g);
  assert.ok(asked.includes("NSCameraUsageDescription"));
  const wanted = [
    ...asked,
    ...all(
      plist,
      /<key>UIApplicationShortcutItemTitle<\/key>\s*<string>(\w+)</g,
    ),
  ];
  for (const name of wanted) {
    for (const language of ["en", "tr"]) {
      assert.ok(
        texts.strings[name]?.localizations[language]?.stringUnit.value,
        `${name} ${language}`,
      );
    }
  }

  const said = JSON.parse(read("mobile/ios/BlueDeck/Localizable.xcstrings"));
  const code = globSync("mobile/ios/BlueDeck/*.swift", { cwd: root })
    .map(read)
    .join("\n");
  const used = all(code, /String\(\s*localized: "([^"]+)"/g);
  assert.ok(used.length > 5);
  for (const text of used) {
    assert.ok(said.strings[text]?.localizations.tr, text);
  }
  assert.deepEqual(
    Object.keys(said.strings).filter((text) => !used.includes(text)),
    [],
  );
});

test("the apps bring no secret and no real person along", () => {
  const files = globSync("mobile/**/*", {
    cwd: root,
    exclude: (path) => /(^|\/)(build|\.gradle|node_modules)$/.test(path),
  }).filter((path) =>
    /\.(?:swift|java|xml|kts|plist|json|mjs|properties|entitlements|xcstrings|md)$/.test(
      path,
    ),
  );
  assert.ok(files.length > 30);
  for (const path of files) {
    const text = read(path);
    assert.doesNotMatch(text, /BEGIN [A-Z ]*PRIVATE KEY/, path);
    assert.doesNotMatch(text, /service_role|eyJ[\w-]{20,}\.eyJ/, path);
    for (const address of all(text, /([\w.+-]+@[\w-]+\.[\w.]+)/g)) {
      assert.match(
        address,
        /@(?:local\.test|example\.(?:com|invalid)|[\dx.]+\w*)$/,
        `${path}: ${address}`,
      );
    }
  }
  assert.ok(!existsSync(new URL("mobile/android/local.properties", root)));
});
