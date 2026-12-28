import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import http from "node:http";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("engine.swift", import.meta.url));
const folder = fileURLToPath(
  new URL("../../node_modules/.cache/bluedeck/", import.meta.url),
);
const program = `${folder}safari-engine`;

/** Built once, and again when its source has changed. */
function build() {
  const isReady =
    existsSync(program) && statSync(program).mtimeMs > statSync(source).mtimeMs;
  if (isReady) return;
  mkdirSync(folder, { recursive: true });
  execFileSync("swiftc", [
    "-O",
    source,
    "-o",
    program,
    "-framework",
    "AppKit",
    "-framework",
    "WebKit",
  ]);
}

/** A page of Safari's own engine, as it is on this Mac. */
export async function openSafari() {
  if (process.platform !== "darwin") {
    throw new Error("Safari's engine only comes with a Mac.");
  }
  build();
  const engine = spawn(program, { stdio: ["pipe", "pipe", "ignore"] });
  const waiting = new Map();
  createInterface({ input: engine.stdout }).on("line", (line) => {
    const { id, value, problem } = JSON.parse(line);
    const { resolve, reject } = waiting.get(id) ?? {};
    waiting.delete(id);
    if (problem) reject?.(new Error(problem));
    else resolve?.(value);
  });
  let last = 0;
  const ask = (command) =>
    new Promise((resolve, reject) => {
      const id = ++last;
      const timer = setTimeout(
        () => reject(new Error(`No answer: ${JSON.stringify(command)}`)),
        30_000,
      );
      const done = (settle) => (value) => {
        clearTimeout(timer);
        settle(value);
      };
      waiting.set(id, { resolve: done(resolve), reject: done(reject) });
      engine.stdin.write(`${JSON.stringify({ ...command, id })}\n`);
    });
  return {
    resize: (width, height) => ask({ size: [width, height] }),
    open: (address) => ask({ open: address }),
    /** Runs the inside of an async function in the page. */
    run: async (code) => JSON.parse(await ask({ run: code })),
    picture: (path) => ask({ picture: path }),
    /** What the page has complained about since the last question. */
    said: () => ask({}),
    close: () => engine.kill(),
  };
}

/**
 * Safari's engine asks for https as soon as a page says so, even on this
 * computer. Between them and a local site stands this server, which leaves
 * that rule out. Returns the address to open instead.
 */
export async function reachable(site) {
  const { hostname, port, origin } = new URL(site);
  if (hostname !== "localhost") return { site: origin, close() {} };
  const server = http.createServer((request, answer) => {
    const headers = { ...request.headers, host: `localhost:${port}` };
    if (headers.origin) headers.origin = origin;
    const onward = http.request(
      {
        host: hostname,
        port,
        path: request.url,
        method: request.method,
        headers,
      },
      (reply) => {
        const kept = { ...reply.headers };
        const rules = kept["content-security-policy"];
        if (rules) {
          kept["content-security-policy"] = String(rules).replace(
            /;?\s*upgrade-insecure-requests/,
            "",
          );
        }
        answer.writeHead(reply.statusCode, kept);
        reply.pipe(answer);
      },
    );
    onward.on("error", () => answer.writeHead(502).end());
    request.pipe(onward);
  });
  await new Promise((resolve) => server.listen(0, resolve));
  return {
    site: `http://localhost:${server.address().port}`,
    close: () => server.close(),
  };
}
