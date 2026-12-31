// Uses the Android app the way somebody on board would, on the emulator that
// is running, with the stand-in for the site behind it (site.mjs):
//   node mobile/trial/android.mjs PICTURES
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const site = "http://localhost:3000";
const app = "app.bluedeck";
const chrome = "com.android.chrome";
const yacht = "/yachts/d121f2fa-2e2e-4b96-8f39-6ef7b4210ebf";
const folder = process.argv[2] || "pictures";
mkdirSync(folder, { recursive: true });

const pause = (seconds) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1_000));
const adb = (...words) =>
  execFileSync("adb", words, { encoding: "utf8", maxBuffer: 64 << 20 });
const shell = (line) => adb("shell", line);

let failed = 0;
function check(what, isTrue, found = "") {
  if (!isTrue) failed += 1;
  console.log(isTrue ? "  ok  " : "  FAIL", what, isTrue ? "" : found);
}

let pictures = 0;
function keep(name) {
  pictures += 1;
  const file = `${folder}/${String(pictures).padStart(2, "0")}-${name}.png`;
  writeFileSync(
    file,
    execFileSync("adb", ["exec-out", "screencap", "-p"], {
      maxBuffer: 64 << 20,
    }),
  );
}

async function until(what, look, seconds = 30) {
  const end = Date.now() + seconds * 1_000;
  let last;
  while (Date.now() < end) {
    try {
      last = await look();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await pause(0.5);
  }
  keep(`missing-${what.replace(/\W+/g, "-").toLowerCase()}`);
  throw new Error(`${what} (${last instanceof Error ? last.message : last})`);
}

const trial = async (what) => (await fetch(`${site}/trial/${what}`)).json();
const seen = () => trial("seen");

// The page inside the app ----------------------------------------------------

let line = null;
let asked = 0;
const waiting = new Map();

/** Chrome tells about its pages; the newest one of the site is the app. */
async function openLine() {
  line?.close();
  line = null;
  const target = await until("a page of BlueDeck", async () => {
    adb("forward", "tcp:9222", "localabstract:chrome_devtools_remote");
    const list = await fetch("http://127.0.0.1:9222/json/list", {
      signal: AbortSignal.timeout(5_000),
    });
    const pages = await list.json();
    return pages.find(
      ({ type, url }) => type === "page" && url.startsWith(site),
    );
  });
  line = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    line.onopen = resolve;
    line.onerror = () => reject(new Error("no line to the page"));
  });
  line.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    waiting.get(id)?.(error ? { error } : result);
    waiting.delete(id);
  };
}

function ask(method, params = {}) {
  if (!line) throw new Error("no page is open");
  asked += 1;
  const id = asked;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method}: ?`)), 15_000);
    waiting.set(id, (answer) => {
      clearTimeout(timer);
      if (answer.error) reject(new Error(answer.error.message));
      else resolve(answer);
    });
    line.send(JSON.stringify({ id, method, params }));
  });
}

async function run(code) {
  const { result, exceptionDetails } = await ask("Runtime.evaluate", {
    expression: `(async () => { ${code} })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) {
    throw new Error(exceptionDetails.exception?.description || "page failed");
  }
  return result.value;
}

const anything = "a, button, label, h1, h2, p, strong, span";
const find = (text, kind = anything) => `
  const parts = [...document.querySelectorAll(${JSON.stringify(kind)})];
  const own = (part) => (part.ariaLabel || part.innerText || "").trim();
  const inFront = [...document.querySelectorAll("dialog[open]")].at(-1) || document;
  const part = parts.find((part) => inFront.contains(part) && part.getClientRects().length && own(part).startsWith(${JSON.stringify(text)}));`;

/** Waits until this can be read on the page. */
const read = (text, seconds) =>
  until(
    `"${text}" on the page`,
    () => run(`${find(text)} return Boolean(part);`),
    seconds,
  );

/** A real tap in the middle of what is called so. */
async function tap(text, kind) {
  await until(`"${text}" to tap on`, () =>
    run(`${find(text, kind)} return Boolean(part);`),
  );
  const [x, y] = await run(`${find(text, kind)}
    const place = async () => {
      part.scrollIntoView({ block: "center" });
      await new Promise((resolve) => setTimeout(resolve, 500));
      const { left, top, width, height } = part.getBoundingClientRect();
      return [left + width / 2, top + height / 2];
    };
    // What comes in later can still move it.
    let before = "", now = await place();
    while (String(now) !== before) {
      before = String(now);
      now = await place();
    }
    return now;`);
  await ask("Input.synthesizeTapGesture", { x, y });
}

/** Taps until this can be read. A busy phone can miss a finger. */
async function tapFor(text, shown) {
  await run(`window.heard = [];
    for (const name of ["touchstart", "pointerdown", "click"])
      addEventListener(name, ({ type, target }) =>
        window.heard.push([type, target.tagName, target.innerText].join(" ")), true);`);
  for (let left = 2; ; left -= 1) {
    await tap(text);
    try {
      return await read(shown, left ? 6 : 30);
    } catch (error) {
      if (!left) throw error;
      console.log(
        "       missed",
        await run("return window.heard.join(' | ');"),
      );
    }
  }
}

async function write(name, text) {
  await until(`the field ${name}`, () =>
    run(`const field = document.querySelector('[name="${name}"]');
      field?.focus(); return Boolean(field);`),
  );
  await ask("Input.insertText", { text });
}

/** The language somebody has chosen on the site. */
const speak = (language) =>
  run(`document.cookie = "language=${language}; path=/";
    localStorage.setItem("bluedeck.language", "${language}");`);

async function go(path) {
  await run(`location.assign(${JSON.stringify(path)});`).catch(() => {});
  await pause(2);
  await openLine();
}

// The phone around it --------------------------------------------------------

function start(...more) {
  adb(
    ...["shell", "am", "start", "-n", `${app}/.AppActivity`],
    ...["--es", "site", site, ...more],
  );
}

/** Leaves the app like somebody who is done, and lets Android end it. */
async function close() {
  line?.close();
  line = null;
  shell("input keyevent KEYCODE_HOME");
  // Chrome writes down what a page has kept once nobody looks at it.
  await pause(4);
  shell(`am force-stop ${chrome}`);
  shell(`am force-stop ${app}`);
}

/** What Android itself shows, as [text or name, middle of it]. */
function screen() {
  shell("uiautomator dump /sdcard/screen.xml");
  const text = shell("cat /sdcard/screen.xml");
  return [...text.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const read = (name) =>
      node.match(new RegExp(` ${name}="([^"]*)"`))?.[1] || "";
    const [left, top, right, bottom] = read("bounds").match(/\d+/g).map(Number);
    return {
      names: [read("text"), read("content-desc"), read("resource-id")],
      middle: [(left + right) / 2, (top + bottom) / 2],
    };
  });
}

/** Presses something outside of the page. */
async function press(pattern, seconds = 15) {
  const { middle } = await until(
    `${pattern} on the screen`,
    () =>
      screen().find(({ names }) => names.some((name) => pattern.test(name))),
    seconds,
  );
  shell(`input tap ${middle.join(" ")}`);
}

/** The app in front and its screen, or nothing while it changes. */
const inFront = () =>
  shell("dumpsys activity activities").match(
    /(?:topResumedActivity|mResumedActivity)[^\n]*? ([\w.]+\/[\w.]+)/,
  )?.[1] || "";
/** Chrome shows the pages of BlueDeck, but not as a browser. */
const isBlueDeck = (name) => /^app\.bluedeck|customtabs/.test(name);

// A day on board -------------------------------------------------------------

async function firstStart() {
  start();
  // What is seen between the tap on the icon and the first page.
  for (const moment of [1, 2, 3, 4, 5]) keep(`start-${moment}`);
  await openLine();
  await speak("tr");
  await go("/dashboard");
  await read("Giriş yapın");
  // Chrome takes a moment until it has read what language this is.
  await pause(3);
  keep("login");
  const offers = screen()
    .flatMap(({ names }) => names)
    .filter((name) => /translate/i.test(name));
  check("Chrome does not offer a translation", !offers.length, offers);
  check(
    "the page fills the window, without the bars of a browser",
    await run(`return matchMedia("(display-mode: standalone)").matches;`),
  );
  check(
    "the way to the pages about BlueDeck is left out",
    !(await run(`return document.body.innerText;`)).includes("Özellikler"),
  );
}

async function login() {
  // The site may already have seen a day before this one.
  const { logins } = await seen();
  await write("email", "captain@local.test");
  await write("password", "Trial-2026!");
  await tap("Giriş yap", "form button");
  await pause(2);
  await openLine();
  await read("Kaan Demir");
  await pause(2);
  keep("dashboard");
  // Chrome writes down what a page has kept once a minute at most.
  await pause(65);
  await close();
  start();
  await openLine();
  await read("Kaan Demir");
  keep("dashboard-again");
  check(
    "the login stays when the app was closed",
    (await seen()).logins === logins + 1,
  );
}

async function notifications() {
  await go("/settings/notifications");
  await tap("Bu cihazda");
  const question = await until("the question of Android", () =>
    screen()
      .flatMap(({ names }) => names)
      .find((name) => /send you notifications/.test(name)),
  );
  check("it asks for BlueDeck", question.includes("BlueDeck"), question);
  keep("permission");
  await press(/^Allow$/);
  await read("Yenilikler artık bu cihaza bildirilecek.", 40);
  keep("notifications-on");
  const device = (await seen()).devices.at(-1);
  check("BlueDeck knows the device", Boolean(device), device);
  shell("input keyevent KEYCODE_HOME");
  // Google may need a moment until it knows an address that is new.
  const sent = await until("the push service", async () => {
    const { ok, result } = await trial("news");
    if (!ok) console.log("       the push service says", result);
    return ok;
  });
  check("Google has taken the notification", sent);
  await until(
    "the notification",
    () => shell("dumpsys notification --noredact").includes("Sintine pompası"),
    60,
  );
  const shown = shell("dumpsys notification --noredact").match(
    /NotificationRecord\([^\n]*pkg=([\w.]+)[^\n]*/g,
  );
  check(
    "it comes from BlueDeck, not from the browser",
    shown?.some((one) => one.includes(`pkg=${app} `)),
    shown,
  );
  shell("cmd statusbar expand-notifications");
  await pause(4);
  keep("notification");
  await press(/Sintine pompası/);
  await pause(3);
  await openLine();
  await read("Sintine pompası damlatıyor");
  await pause(3);
  keep("opened-from-notification");
  const path = await run("return location.pathname;");
  check("a tap leads to what it is about", path === `${yacht}/work`, path);
}

async function workOnBoard() {
  const before = (await seen()).photos.length;
  await go(`${yacht}/work`);
  await tap("Listeyi PDF olarak kaydet");
  await until("the PDF among the downloads", () =>
    shell("ls /sdcard/Download").includes(".pdf"),
  );
  // An older Chrome opens it at once, a newer one says first that it is there.
  const isRead = () => {
    const name = inFront();
    return name && !isBlueDeck(name);
  };
  const offer = () => screen().find(({ names }) => names.includes("Open"));
  const found = await until("the file", () => isRead() || offer());
  if (found.middle) shell(`input tap ${found.middle.join(" ")}`);
  // That is said for a few seconds only, and a busy phone can miss the finger.
  // The file is among the downloads all the same.
  const isOpen = await until("the reader", isRead, 15).then(
    () => true,
    () => false,
  );
  check("the PDF is saved", true);
  if (isOpen) {
    await pause(4);
    keep("pdf");
    shell("input keyevent KEYCODE_BACK");
    await until("BlueDeck behind the reader", () => isBlueDeck(inFront()));
  } else {
    // The finger may have met what Chrome has said next in the same place.
    await go(`${yacht}/work`);
  }

  await tap("Sintine pompası damlatıyor");
  await tapFor("Fotoğraf ekle", "Galeriden seç");
  keep("photo-choice");
  await tap("Fotoğraf çek");
  await press(
    /^(While using the app|Uygulamayı kullanırken|Allow|Only this time)$/,
  );
  await until("the camera", () => /camera/i.test(inFront()));
  await pause(4);
  keep("camera");
  for (const name of [
    /shutter_button$|^Shutter/i,
    /done_button$|^Done$|^OK$/i,
  ]) {
    await press(name, 20);
    await pause(3);
  }
  const arrived = async () => (await seen()).photos.length;
  await until("the photo", async () => (await arrived()) > before, 40);
  await pause(2);
  keep("photo-added");
  const { type, size } = (await seen()).photos.at(-1);
  check("the photo is ready to be stored", type === "image/jpeg", type);
  check("and not too large", size > 1_000 && size < 4 << 20, size);

  shell("input keyevent KEYCODE_BACK");
  await read("Listeyi PDF olarak kaydet");
  check("back leads to the page before", true);
}

async function withoutConnection() {
  start();
  await openLine();
  await read("Kaan Demir");
  // The site keeps a page some seconds after it was opened.
  await pause(8);
  await close();
  await trial("offline");
  shell("cmd connectivity airplane-mode enable");
  await pause(2);
  start();
  await openLine();
  await read("Kaan Demir");
  // A slow machine paints later than it knows.
  await pause(5);
  keep("offline");
  check("without a connection the page is still there", true);
  await trial("online");
  shell("cmd connectivity airplane-mode disable");
}

async function links() {
  await close();
  adb(
    ...["shell", "am", "start", "-W", "-a", "android.intent.action.VIEW"],
    ...["-c", "android.intent.category.BROWSABLE", "-p", app],
    ...["-d", "https://www.bluedeck.app/invitations/0123456789abcdef"],
    ...["--es", "site", site],
  );
  await openLine();
  await read("S/Y Poyraz");
  await pause(2);
  keep("invitation");
  const path = await run("return location.pathname;");
  check(
    "an invitation opens in the app",
    path.startsWith("/invitations/"),
    path,
  );
  shell("input keyevent KEYCODE_BACK");
  await pause(2);
  check(
    "back from the first page leaves the app",
    !isBlueDeck(inFront()),
    inFront(),
  );
}

/** In a size the store takes: at most twice as high as wide. */
async function picturesForTheStore() {
  shell("wm size 1080x2160");
  shell("settings put global sysui_demo_allowed 1");
  for (const what of [
    "enter",
    "clock -e hhmm 0941",
    "battery -e level 100 -e plugged false",
    "network -e wifi show -e level 4 -e fully true",
    "notifications -e visible false",
  ]) {
    shell(`am broadcast -a com.android.systemui.demo -e command ${what}`);
  }
  await close();
  start();
  await openLine();
  // Chrome introduces itself once.
  await press(/^Got it$/).catch(() => {});
  const pages = ["", "/work", "/maintenance", "/inventory", "/logbook"];
  for (const [language, headlines] of Object.entries({
    tr: ["Arızalar ve işler", "Bakım", "Envanter", "Seyir defteri"],
    en: ["Defects and work", "Maintenance", "Inventory", "Logbook"],
  })) {
    await speak(language);
    for (const [index, page] of pages.entries()) {
      await go(`${yacht}${page}`);
      await read(["M/Y Deniz Yıldızı", ...headlines][index]);
      // Until the photos have come as well.
      await pause(2);
      keep(`store-${language}${page.replace("/", "-")}`);
    }
  }
}

adb("reverse", "tcp:3000", "tcp:3000");
// On a computer nobody can prove that the site and the app belong together.
shell(
  `echo '_ --disable-fre --no-first-run --disable-digital-asset-link-verification-for-url=${site}' > /data/local/tmp/chrome-command-line`,
);
shell(`am set-debug-app --persistent ${chrome}`);
shell(`pm set-app-links-allowed --user 0 --package ${app} true`);
shell(
  `pm set-app-links-user-selection --user 0 --package ${app} true localhost`,
);
await trial("online");
for (const part of [
  firstStart,
  login,
  workOnBoard,
  notifications,
  links,
  withoutConnection,
  picturesForTheStore,
]) {
  console.log(part.name);
  try {
    await part();
  } catch (error) {
    check(part.name, false, error.message);
    keep(`${part.name}-stopped`);
    shell("cmd statusbar collapse");
    await trial("online");
    await close();
    start();
    await openLine().catch(() => {});
  }
}
const { errors, unknown } = await seen();
check("no page has complained", !errors.length, JSON.stringify(errors));
if (unknown.length) console.log("not written down:", unknown);
line?.close();
console.log(failed ? `${failed} failed` : "everything works");
process.exit(failed ? 1 : 0);
