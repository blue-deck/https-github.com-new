// A stand-in for BlueDeck, for the trials of the apps: the real pages of the
// site, a made-up captain, and answers that were written down once instead of
// a database (answers.json). After `build.mjs`:
//   node mobile/trial/site.mjs
// The apps open http://localhost:3000. Under /trial/ a trial learns what has
// arrived here, sends a notification or takes the connection away.
import { spawn } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import { createServer as createApple, connect } from "node:http2";
import { fileURLToPath } from "node:url";
import { loadModule } from "../../tests/helpers/loadModule.mjs";

const root = new URL("../../", import.meta.url);
const port = 3000;
const pages = 3001;
const answers = JSON.parse(
  readFileSync(new URL("answers.json", import.meta.url), "utf8"),
);
/** What the crew has written, for pictures of the English site. */
const english = Object.entries(
  JSON.parse(readFileSync(new URL("english.json", import.meta.url), "utf8")),
);
const yacht = Object.keys(answers).find((path) =>
  /^\/api\/yachts\/[\w-]{36}$/.test(path),
);

// The site itself, without its services.
const next = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", String(pages)],
  { cwd: fileURLToPath(root), stdio: ["ignore", "inherit", "inherit"] },
);
const stop = () => {
  next.kill();
  process.exit();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", (code) => process.exit(code ?? 1));

const captain = {
  id: "28bf2f77-f4da-4357-bd53-81b190014390",
  aud: "authenticated",
  role: "authenticated",
  email: "captain@local.test",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-12-27T12:00:00Z",
};
const sessionId = "70000000-0000-4000-8000-0000000000aa";

function newSession() {
  const expiresAt = Math.floor(Date.now() / 1_000) + 3_600;
  const part = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const pass = [
    part({ alg: "HS256", typ: "JWT" }),
    part({ sub: captain.id, session_id: sessionId, exp: expiresAt }),
    // Nobody here looks at the signature.
    part("trial"),
  ].join(".");
  return {
    access_token: pass,
    refresh_token: randomBytes(12).toString("hex"),
    token_type: "bearer",
    expires_in: 3_600,
    expires_at: expiresAt,
    user: captain,
  };
}

/** What has arrived here, for the trials to look at. */
const seen = { logins: 0, devices: [], photos: [], errors: [], unknown: [] };
let online = true;

const { createWebPushKeys, sendWebPush } = loadModule(
  "app/lib/webPushServer.ts",
);
const keys = createWebPushKeys();

/** The services of the site that these trials need. */
async function serve(request, url, body) {
  const { pathname } = url;
  const { method } = request;
  const read = () => JSON.parse(body.toString() || "{}");
  if (pathname === "/api/auth/login") {
    seen.logins += 1;
    const { access_token, refresh_token } = newSession();
    return { ok: true, accessToken: access_token, refreshToken: refresh_token };
  }
  if (pathname === "/auth/v1/user") return captain;
  if (pathname === "/auth/v1/token") return newSession();
  if (pathname === "/api/site-errors") {
    seen.errors.push(read());
    return { ok: true };
  }
  if (pathname === "/api/notifications/device") {
    if (method === "GET") return { ok: true, key: keys.publicKey, app: true };
    if (method === "PUT") seen.devices.push(read());
    if (method === "DELETE") seen.devices.length = 0;
    return { ok: true };
  }
  if (/^\/api\/yachts\/[\w-]+\/photos$/.test(pathname) && method === "POST") {
    const form = await new Response(body, {
      headers: request.headers,
    }).formData();
    const photo = form.get("photo");
    const link = `/api/photos/sent-${seen.photos.length}`;
    seen.photos.push({
      type: photo.type,
      size: photo.size,
      content: Buffer.from(await photo.arrayBuffer()),
    });
    const owner = `${yacht}/work/${form.get("recordId")}`;
    const at = new Date().toISOString();
    answers[owner]?.work.photos.push({
      id: String(form.get("id")),
      stage: "before",
      link,
      by: "Kaan Demir",
      at,
      mayDelete: true,
    });
    return { ok: true };
  }
  if (pathname.startsWith("/api/crew-invitations/")) {
    if (method !== "GET") return { ok: true };
    return {
      ok: true,
      invitation: {
        position: "Captain",
        department: "Bridge",
        recipientLabel: "c•••@local.test",
        status: "pending",
        yours: request.headers.authorization ? true : null,
        yachtName: "S/Y Poyraz",
        captainName: "Olivia Stone",
        expiresAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
      },
    };
  }
  if (method !== "GET") return { ok: true };
  if (!request.headers.authorization) {
    return [401, { ok: false, code: "login_required" }];
  }
  if (answers[pathname]) return answers[pathname];
  seen.unknown.push(pathname);
  return [404, { ok: false, code: "unknown" }];
}

const pictures = [
  "yacht-under-way-v1.webp",
  "crew-on-deck-v1.webp",
  "teak-after-v1.webp",
].map((name) => readFileSync(new URL(`public/media/${name}`, root)));

function sendPhoto(pathname, response) {
  const sent = pathname.match(/\/sent-(\d+)$/);
  if (sent) {
    const { type, content } = seen.photos[sent[1]];
    response.writeHead(200, { "Content-Type": type }).end(content);
    return;
  }
  const number = Number(pathname.match(/\d+$/)?.[0]) || 0;
  response
    .writeHead(200, { "Content-Type": "image/webp" })
    .end(pictures[number % pictures.length]);
}

/** A page with one line, as small as a PDF can be. */
function paper(title) {
  const text = `BT /F1 24 Tf 72 720 Td (${title}) Tj ET`;
  return Buffer.from(
    [
      "%PDF-1.4",
      "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
      "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
      "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj",
      `4 0 obj<</Length ${text.length}>>stream\n${text}\nendstream endobj`,
      "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj",
      "trailer<</Root 1 0 R>>",
      "%%EOF",
    ].join("\n"),
    "latin1",
  );
}

const news = {
  title: "Elif Şahin Kaya",
  body: "Sintine pompası yine damlatıyor, bakabilir misin?",
  link: `/yachts/${yacht.split("/").at(-1)}/work`,
  tag: "work_noted:trial",
  unread: 2,
};

/** Has the site write to the device that signed up here last. */
async function sendNews() {
  const device = seen.devices.at(-1);
  if (!device) return { ok: false, code: "no_device" };
  const { address, p256dh, auth } = device;
  const to = { endpoint: address, p256dh, auth };
  if (!address.includes("push.apple.com")) {
    const result = await sendWebPush(to, JSON.stringify(news), keys, {
      subject: news.tag,
      urgent: true,
    });
    return { ok: result === "sent", result };
  }
  return throughApple(to);
}

/** What Apple would get, handed to the simulator that is running. */
async function throughApple(to) {
  // Of the kind Apple gives out. Nobody here looks at what it signs.
  process.env.APPLE_PUSH_KEY_ID ||= "TRIAL";
  process.env.APPLE_PUSH_KEY ||= generateKeyPairSync("ec", {
    namedCurve: "P-256",
  }).privateKey.export({ type: "pkcs8", format: "pem" });
  const { openAppleLine } = loadModule("app/lib/applePushServer.ts", {
    "app/lib/storeApps.ts": { appId: "app.bluedeck", appleTeamId: "TRIAL" },
  });
  const apple = createApple();
  const arrived = new Promise((resolve) => {
    apple.on("stream", (stream) => {
      let text = "";
      stream.on("data", (part) => (text += part));
      stream.on("end", () => {
        stream.respond({ ":status": 200 });
        stream.end();
        resolve(text);
      });
    });
  });
  await new Promise((ready) => apple.listen(0, "127.0.0.1", ready));
  const line = openAppleLine(() =>
    connect(`http://127.0.0.1:${apple.address().port}`),
  );
  const result = await line.send(to, news, "tr");
  line.close();
  apple.close();
  if (result !== "sent") return { ok: false, result };
  const payload = await arrived;
  const push = spawn("xcrun", [
    ...[
      "simctl",
      "push",
      process.env.SIMULATOR || "booted",
      "app.bluedeck",
      "-",
    ],
  ]);
  push.stdin.end(payload);
  let said = "";
  for (const from of [push.stdout, push.stderr]) {
    from.on("data", (part) => (said += part));
  }
  const [code] = await once(push, "exit");
  return { ok: code === 0, result, size: payload.length, said };
}

async function steer(url, response) {
  const answer = (value) =>
    response
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify(value));
  switch (url.pathname) {
    case "/trial/seen":
      return answer({
        ...seen,
        photos: seen.photos.map(({ type, size }) => ({ type, size })),
      });
    case "/trial/offline":
      online = false;
      return answer({ ok: true });
    case "/trial/online":
      online = true;
      return answer({ ok: true });
    case "/trial/news":
      return answer(await sendNews());
    default:
      return response.writeHead(404).end();
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${port}`);
  if (url.pathname.startsWith("/trial/")) return steer(url, response);
  if (!online) return request.socket.destroy();
  const parts = [];
  for await (const part of request) parts.push(part);
  const body = Buffer.concat(parts);
  if (url.pathname.startsWith("/api/photos/")) {
    return sendPhoto(url.pathname, response);
  }
  if (url.pathname.startsWith("/storage/v1/object/sign/")) {
    return response
      .writeHead(200, { "Content-Type": "application/pdf" })
      .end(paper("BlueDeck trial document"));
  }
  if (/^\/(?:api|auth\/v1)\//.test(url.pathname)) {
    const answer = await serve(request, url, body);
    const [status, value] = Array.isArray(answer) ? answer : [200, answer];
    let text = JSON.stringify(value);
    // As on the site: what somebody has chosen, then what the device speaks.
    const { cookie = "", "accept-language": spoken = "" } = request.headers;
    const language = cookie.match(/\blanguage=(\w\w)/)?.[1] || spoken;
    if (/^en\b/i.test(language)) {
      for (const [own, other] of english) text = text.replaceAll(own, other);
    }
    return response
      .writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(text);
  }
  const page = http.request(
    {
      port: pages,
      path: request.url,
      method: request.method,
      headers: request.headers,
    },
    (answer) => {
      response.writeHead(answer.statusCode, answer.headers);
      answer.pipe(response);
    },
  );
  page.on("error", () => response.destroy());
  page.end(body);
});
server.listen(port, () => console.log(`BlueDeck stands at ${port}`));
