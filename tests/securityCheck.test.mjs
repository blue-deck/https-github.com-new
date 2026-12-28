import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const settle = () => new Promise((resolve) => setImmediate(resolve));

/**
 * A form with the security check. `runs` holds what Cloudflare was asked to
 * draw; its answers are given by calling the functions in there.
 */
function form(
  t,
  { siteKey = "0x-site", atOnce = false, blocked = false, page = {} } = {},
) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const seen = { runs: [], removed: [], reset: [], noted: [], loads: 0 };
  let language = "en";
  const document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
  });
  const turnstile = {
    render: (container, options) => `${seen.runs.push(options)}`,
    remove: (id) => seen.removed.push(id),
    reset: (id) => seen.reset.push(id),
  };
  let measured = () => {};
  Object.assign(globalThis, {
    document,
    window: {
      turnstile,
      setTimeout: (...timer) => setTimeout(...timer),
      clearTimeout: (timer) => clearTimeout(timer),
    },
    ResizeObserver: class {
      constructor(change) {
        measured = change;
      }
      observe() {}
      disconnect() {}
    },
  });
  t.after(() => {
    for (const name of ["document", "window", "ResizeObserver"]) {
      delete globalThis[name];
    }
  });

  const { react, show } = stage();
  const { useSecurityCheck: ask } = loadModule(
    "app/components/useSecurityCheck.tsx",
    {
      react,
      "app/components/LanguageProvider.tsx": {
        useLanguage: () => ({ language }),
      },
      "app/lib/browserErrors.ts": {
        noteBrowserProblem: (message) => seen.noted.push(message),
      },
      "app/lib/turnstileClient.ts": {
        async loadTurnstile() {
          seen.loads += 1;
          if (blocked) throw new Error("blocked");
          return turnstile;
        },
      },
    },
  );
  const check = show(() => ask(siteKey, "signup", atOnce));
  let width = page.width ?? 320;
  let drawn;
  /** Puts on the page what the form shows now, as React would. */
  async function look() {
    const { widget } = check.now;
    if (drawn && drawn.key !== widget?.key) {
      drawn.part.leave();
      drawn = undefined;
    }
    if (widget && drawn) {
      drawn.widget = widget;
      drawn.part.again();
    } else if (widget) {
      drawn = { key: widget.key, widget };
      const { type } = widget;
      const place = drawn;
      drawn.part = show(() => {
        const element = type(place.widget.props);
        element.props.ref.current ??= {
          getBoundingClientRect: () => ({ width }),
        };
        element.props.children[1].props.ref.current ??= {};
        return element;
      });
    }
    await settle();
    return drawn ? renderToStaticMarkup(drawn.part.now) : "";
  }
  return {
    ...seen,
    seen,
    look,
    document,
    get check() {
      return check.now;
    },
    get run() {
      return seen.runs.at(-1);
    },
    speak(chosen) {
      language = chosen;
      check.again();
    },
    resize(to) {
      width = to;
      measured();
      return settle();
    },
    /** Whether a promised pass is still on its way. */
    async waits(pass) {
      const open = {};
      return (await Promise.race([pass, settle().then(() => open)])) === open;
    },
  };
}

test("the check begins when somebody starts to write", async (t) => {
  const page = form(t);
  assert.equal(await page.look(), "");
  assert.equal(page.seen.loads, 0, "nothing is loaded for a mere visitor");

  page.check.start();
  assert.match(await page.look(), /data-unseen="true"/);
  assert.equal(page.run.sitekey, "0x-site");
  assert.equal(page.run.action, "signup");
  assert.equal(page.run.appearance, "interaction-only");
  assert.equal(page.run.retry, "auto");
});

test("a page can ask for it at once", async (t) => {
  const page = form(t, { atOnce: true });
  await page.look();
  assert.equal(page.runs.length, 1);
});

test("a pass is good for one request", async (t) => {
  const page = form(t, { atOnce: true });
  await page.look();
  page.run.callback("first");
  assert.equal(await page.check.pass(), "first");

  page.check.renew();
  await page.look();
  assert.deepEqual(page.removed, ["1"]);
  page.runs[0].callback("late");
  const next = page.check.pass();
  assert.equal(await page.waits(next), true, "an old answer does not count");
  page.run.callback("second");
  assert.equal(await next, "second");
});

test("who is quicker than the check does not have to press again", async (t) => {
  const page = form(t);
  const pass = page.check.pass();
  await page.look();
  assert.equal(await page.waits(pass), true);
  page.run.callback("pass");
  assert.equal(await pass, "pass");
});

test("some people have to tick a box", async (t) => {
  const page = form(t, { atOnce: true });
  await page.look();
  page.run["error-callback"]("600010");
  page.run["before-interactive-callback"]();
  const html = await page.look();
  assert.match(html, /Tick the box to continue/);
  assert.doesNotMatch(html, /data-unseen/);

  const pass = page.check.pass();
  t.mock.timers.tick(600_000);
  assert.equal(await page.waits(pass), true, "they can take their time");
  page.run["after-interactive-callback"]();
  page.run.callback("ticked");
  assert.equal(await pass, "ticked");
  assert.match(await page.look(), /data-unseen/);
});

test("the box speaks the language of the page", async (t) => {
  const page = form(t, { atOnce: true });
  await page.look();
  assert.equal(page.run.language, "en");
  page.run["before-interactive-callback"]();
  assert.match(await page.look(), /Tick the box/);

  page.speak("tr");
  await page.look();
  assert.deepEqual([page.run.language, page.removed], ["tr", ["1"]]);
  // This run may well let somebody through without a box.
  assert.match(await page.look(), /data-unseen/);
  const pass = page.check.pass();
  page.run.callback("yeni");
  assert.equal(await pass, "yeni");
});

test("a hiccup is not reported", async (t) => {
  const page = form(t, { atOnce: true });
  await page.look();
  const pass = page.check.pass();
  page.run["error-callback"]("600010");
  assert.match(await page.look(), /takes a little longer/);
  page.run.callback("pass");
  assert.equal(await pass, "pass");
  assert.match(await page.look(), /data-unseen/);

  // A success ends the counting.
  page.run["error-callback"]("600010");
  page.run["error-callback"]("600010");
  assert.equal(await page.waits(page.check.pass()), true);
});

test("a check that does not work ends with one message, and pressing again tries again", async (t) => {
  const page = form(t);
  const pass = page.check.pass();
  await page.look();
  for (let time = 0; time < 4; time += 1) page.run["error-callback"]("600010");
  assert.equal(await pass, null);
  assert.match(page.check.failure, /security check did not work/);
  assert.match(await page.look(), /data-unseen/, "the form says it, not two");
  t.mock.timers.tick(0);
  assert.deepEqual(page.removed, ["1"]);

  const again = page.check.pass();
  await page.look();
  assert.equal(page.runs.length, 2);
  page.run.callback("pass");
  assert.equal(await again, "pass");
  assert.deepEqual(page.removed, ["1"], "nothing is removed twice");
  // The administrators hear why, once for every time it did not work.
  assert.deepEqual(page.seen.noted, ["Security check failed (600010)"]);
});

test("a check that says nothing at all ends as well", async (t) => {
  // Something on the device keeps Cloudflare's frame from ever answering.
  const silent = form(t, { atOnce: true });
  await silent.look();
  t.mock.timers.tick(600_000);
  assert.match(await silent.look(), /data-unseen/, "nobody is waiting yet");

  const pass = silent.check.pass();
  await silent.look();
  t.mock.timers.tick(4_999);
  assert.match(await silent.look(), /data-unseen/);
  t.mock.timers.tick(1);
  assert.match(await silent.look(), /takes a little longer/);
  t.mock.timers.tick(14_999);
  assert.equal(await silent.waits(pass), true);
  t.mock.timers.tick(1);
  assert.equal(await pass, null);
  assert.match(await silent.look(), /data-unseen/);
  assert.deepEqual(silent.seen.noted, ["Security check failed (no-answer)"]);

  // The next press begins a new check.
  const again = silent.check.pass();
  await silent.look();
  assert.equal(silent.runs.length, 2);
  silent.run.callback("pass");
  assert.equal(await again, "pass");
});

test("the clock stands still while somebody has a box to tick", async (t) => {
  const page = form(t);
  const pass = page.check.pass();
  await page.look();
  t.mock.timers.tick(15_000);
  page.run["before-interactive-callback"]();
  assert.match(await page.look(), /Tick the box/);
  t.mock.timers.tick(600_000);
  assert.equal(await page.waits(pass), true);
  page.run["after-interactive-callback"]();
  await page.look();
  t.mock.timers.tick(20_000);
  assert.equal(await pass, null, "ticked, and then nothing more came");
});

test("nobody waits for ever", async (t) => {
  const stalled = form(t);
  const pass = stalled.check.pass();
  await stalled.look();
  stalled.run["error-callback"]("110200");
  t.mock.timers.tick(19_999);
  assert.equal(await stalled.waits(pass), true);
  t.mock.timers.tick(1);
  assert.equal(await pass, null);
  assert.equal(stalled.seen.noted.length, 1);
});

test("an old browser is told at once", async (t) => {
  const page = form(t);
  const pass = page.check.pass();
  await page.look();
  page.run["unsupported-callback"]();
  assert.equal(await pass, null);
});

test("a blocked script is tried twice", async (t) => {
  const page = form(t, { blocked: true });
  const pass = page.check.pass();
  await page.look();
  assert.equal(page.seen.loads, 1);
  t.mock.timers.tick(1_500);
  assert.equal(await pass, null);
  assert.equal(page.seen.loads, 2);
});

test("an expired pass is not sent", async (t) => {
  const page = form(t, { atOnce: true });
  await page.look();
  for (const end of ["expired-callback", "timeout-callback"]) {
    page.run.callback("old");
    page.run[end]();
    const pass = page.check.pass();
    assert.equal(await page.waits(pass), true, end);
    page.run.callback("new");
    assert.equal(await pass, "new");
  }

  // A phone was put away in between.
  page.document.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(page.reset, []);
  t.mock.timers.tick(300_000);
  page.document.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(page.reset, ["1"]);
  assert.equal(await page.waits(page.check.pass()), true);
});

test("a narrow form gets the small box", async (t) => {
  const page = form(t, { atOnce: true, page: { width: 250 } });
  await page.look();
  assert.equal(page.run.size, "compact");
  page.run.callback("narrow");
  await page.resize(290);
  assert.equal(page.runs.length, 1, "it stays as long as it fits");
  await page.resize(300);
  assert.equal(page.run.size, "flexible");
  assert.deepEqual(page.removed, ["1"]);
  assert.equal(await page.waits(page.check.pass()), true);
});

test("a form that is left hears nothing any more", async (t) => {
  const page = form(t, { atOnce: true });
  await page.look();
  const [{ callback }] = page.runs;
  page.check.renew();
  await page.look();
  callback("late");
  assert.equal(await page.waits(page.check.pass()), true);
});

test("without a key, as on a developer's computer, there is no check", async (t) => {
  const page = form(t, { siteKey: "", atOnce: true });
  assert.equal(await page.look(), "");
  assert.equal(await page.check.pass(), "");
  assert.equal(page.seen.loads, 0);
});
