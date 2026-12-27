import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

test("public crew media URLs are centralized and bounded", async () => {
  const [safety, publicData] = await Promise.all([
    source("app/lib/publicCrewSafety.ts"),
    source("app/lib/findCrewData.ts"),
  ]);

  assert.match(safety, /export function publicCrewMediaUrl/);
  assert.match(safety, /const normalizedCrewId = normalizePublicCrewId\(crewId\)/);
  assert.match(safety, /kind !== "avatar" && kind !== "gallery"/);
  assert.match(safety, /Number\.isSafeInteger\(slot\)/);
  assert.match(safety, /slot < 0 \|\|\s*slot > 3/);
  assert.match(
    safety,
    /`\/api\/find-crew\/\$\{encodeURIComponent\(normalizedCrewId\)\}\/media\?\$\{search\.toString\(\)\}`/,
  );
  assert.match(publicData, /publicCrewMediaUrl,/);
  assert.doesNotMatch(publicData, /function publicCrewMediaUrl\(/);
});

test("public media route supports a full application page without immediate throttling", async () => {
  const route = await source("app/api/find-crew/[crewId]/media/route.ts");

  assert.match(route, /find-crew-media:[\s\S]*?150,[\s\S]*?60_000/);
});
