import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const requireNative = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);
const compiled = new Map();

function load(path, globals = {}, mocks = {}) {
  if (!compiled.has(path)) compiled.set(path, ts.transpileModule(readFileSync(new URL(path, root), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText);
  const loadedModule = { exports: {} };
  const require = (name) => name in mocks ? mocks[name] : requireNative(name);
  new Function("require", "module", "exports", ...Object.keys(globals), compiled.get(path))(
    require, loadedModule, loadedModule.exports, ...Object.values(globals),
  );
  return loadedModule.exports;
}

function browser() {
  const scripts = [];
  const timers = new Map();
  let nextTimer = 0;
  const document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
    getElementById(id) { return scripts.find((script) => script.id === id) || null; },
    createElement() {
      const script = new EventTarget();
      script.remove = () => { const i = scripts.indexOf(script); if (i !== -1) scripts.splice(i, 1); };
      return script;
    },
    head: { appendChild(script) { scripts.push(script); } },
  });
  const window = {
    setTimeout(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  return { window, document, scripts, timers };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("concurrent widgets share one async script and resolve on load without calling incompatible ready", async () => {
  const context = browser();
  const { loadTurnstile } = load("app/lib/turnstileClient.ts", context);
  const first = loadTurnstile();
  assert.equal(loadTurnstile(), first);
  assert.equal(context.scripts.length, 1);
  assert.equal(context.scripts[0].async, true);
  let readyCalls = 0;
  const api = {
    render() {},
    ready() {
      readyCalls++;
      throw new Error("[Cloudflare Turnstile] Remove async/defer from the Turnstile api.js script tag before using turnstile.ready()..");
    },
  };
  context.window.turnstile = api;
  let resolved = false;
  first.then(() => { resolved = true; });
  await flush();
  assert.equal(resolved, false, "the shared loader waits for the script load event");
  context.scripts[0].dispatchEvent(new Event("load"));
  assert.equal(readyCalls, 0, "async Turnstile scripts must not call turnstile.ready()");
  assert.equal(await first, api);
  assert.equal(loadTurnstile(), first, "later forms reuse the successful load");
  assert.equal(context.timers.size, 0);
  context.scripts[0].dispatchEvent(new Event("error"));
  assert.equal(await loadTurnstile(), api, "late script events cannot invalidate the loaded API");
});

test("an API already loaded by a previous form is reused without injecting a script or calling ready", async () => {
  const context = browser();
  const api = {
    render() {},
    ready() { assert.fail("ready is incompatible with the async script"); },
  };
  context.window.turnstile = api;
  const { loadTurnstile } = load("app/lib/turnstileClient.ts", context);
  assert.equal(await loadTurnstile(), api);
  assert.equal(context.scripts.length, 0);
  assert.equal(context.timers.size, 0);
});

test("failed or blocked script loads are removed so navigation/manual retry can recover", async () => {
  for (const kind of ["error", "timeout", "missing-api"]) {
    const context = browser();
    const { loadTurnstile } = load("app/lib/turnstileClient.ts", context);
    const pending = loadTurnstile();
    const rejected = assert.rejects(pending, /could not load/);
    const oldScript = context.scripts[0];
    if (kind === "error") oldScript.dispatchEvent(new Event("error"));
    else if (kind === "timeout") [...context.timers.values()][0].callback();
    else oldScript.dispatchEvent(new Event("load"));
    await rejected;
    assert.equal(context.scripts.length, 0);
    assert.equal(context.timers.size, 0);
    const retry = loadTurnstile();
    assert.equal(context.scripts.length, 1);
    assert.notEqual(context.scripts[0], oldScript);
    const api = { render() {} };
    context.window.turnstile = api;
    context.scripts[0].dispatchEvent(new Event("load"));
    assert.equal(await retry, api);
  }
});
