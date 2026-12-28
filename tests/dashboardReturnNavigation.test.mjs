import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("the pages behind the dashboard lead back to it", async () => {
  for (const path of [
    "app/[lang]/yachts/YachtsPage.tsx",
    "app/[lang]/crew/tasks/MyDeckPage.tsx",
    "app/[lang]/admin/AdministrationPage.tsx",
    "app/[lang]/portal/applications/MyApplications.tsx",
    "app/[lang]/portal/team/TeamPage.tsx",
    "app/[lang]/hiring/JobPosts.tsx",
  ]) {
    const source = await readFile(new URL(path, root), "utf8");
    assert.match(
      source,
      /back( = |=\{)\{ href: "\/dashboard"|href="\/dashboard"/,
      `${path} has no way back to the dashboard`,
    );
  }
});
