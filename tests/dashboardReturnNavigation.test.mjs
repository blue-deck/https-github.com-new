import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("the pages behind the dashboard lead back to it", async () => {
  for (const path of [
    "app/yachts/page.tsx",
    "app/crew/tasks/page.tsx",
    "app/admin/page.tsx",
    "app/portal/applications/MyApplications.tsx",
    "app/hiring/JobPosts.tsx",
  ]) {
    const source = await readFile(new URL(path, root), "utf8");
    assert.match(
      source,
      /back=\{\{ href: "\/dashboard"|href="\/dashboard"/,
      `${path} has no way back to the dashboard`,
    );
  }
});
