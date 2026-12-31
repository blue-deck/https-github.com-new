import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

test("browser chrome stays white across regular, installed, and offline routes", async () => {
  const [layout, globalStyles, frame, manifest, serviceWorker] =
    await Promise.all([
      source("app/[lang]/layout.tsx"),
      source("app/globals.css"),
      source("app/components/site/site.module.css"),
      source("app/manifest.ts"),
      source("public/sw.js"),
    ]);

  assert.match(layout, /statusBarStyle:\s*"default"/);
  assert.match(layout, /themeColor:\s*"#ffffff"/);
  assert.doesNotMatch(layout, /themeColor:\s*"#071631"/);

  assert.match(globalStyles, /html\s*\{[^}]*background:\s*#ffffff;/);
  assert.match(frame, /\.header\s*\{[^}]*position:\s*relative;/);
  assert.doesNotMatch(frame, /\.header\s*\{[^}]*position:\s*(?:fixed|sticky);/);
  // The bar of a phone at the bottom is as white as the browser's own.
  assert.match(
    frame,
    /\.tabs\s*\{[^}]*position:\s*fixed;[^}]*background:\s*#fff;/,
  );

  assert.match(manifest, /theme_color:\s*"#ffffff"/);
  assert.doesNotMatch(manifest, /theme_color:\s*"#071631"/);

  assert.match(serviceWorker, /<meta name="theme-color" content="#ffffff" \/>/);
  assert.doesNotMatch(
    serviceWorker,
    /<meta name="theme-color" content="#071631" \/>/,
  );
});

test("in the app on Android the header goes on behind the clock, and Chrome does not offer to translate", async () => {
  const layout = await source("app/[lang]/layout.tsx");
  const [, script] = layout.match(/beforeFirstPaint = `([^`]+)`/);
  const [, header] = (await source("app/globals.css")).match(
    /--bluedeck-header-surface: (#\w{6});/,
  );
  const phone = "Mozilla/5.0 (Linux; Android 16; K) Chrome/143.0.0.0 Mobile";
  const iPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)";

  /** What a page tells Chrome. */
  function told({ userAgent, installed, known = true }) {
    const metas = known ? [{ name: "theme-color", content: "#ffffff" }] : [];
    const document = {
      addEventListener() {},
      querySelector: () => metas[0] || null,
      createElement: () => ({}),
      head: {
        appendChild(meta) {
          metas.push(meta);
          return meta;
        },
      },
    };
    new Function("document", "navigator", "matchMedia", "localStorage", script)(
      document,
      { userAgent },
      (query) => ({
        matches: installed && query === "(display-mode: standalone)",
      }),
      {},
    );
    return metas.map(({ name, content }) => `${name} ${content}`);
  }

  const inApp = { userAgent: phone, installed: true };
  const app = [`theme-color ${header}`, "google notranslate"];
  assert.deepEqual(told(inApp), app);
  // The page can still be on its way when this runs.
  assert.deepEqual(told({ ...inApp, known: false }), app);
  for (const elsewhere of [
    { userAgent: phone, installed: false },
    { userAgent: iPhone, installed: true },
  ]) {
    assert.deepEqual(told(elsewhere), ["theme-color #ffffff"]);
  }
});
