import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

function sourceFiles(directory) {
  return readdirSync(new URL(directory, root), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:ts|tsx|mjs|js)$/.test(entry.name))
    .map((entry) => `${entry.parentPath ?? entry.path}/${entry.name}`);
}

test("retired contract URLs redirect instead of returning 404", async () => {
  const config = loadModule("next.config.ts").default;
  const redirects = await config.redirects();
  const find = (source) => redirects.find((rule) => rule.source === source);

  assert.deepEqual(find("/contracts"), {
    source: "/contracts",
    destination: "/dashboard",
    permanent: false,
  });
  assert.deepEqual(find("/yachts/:id/contract-studio"), {
    source: "/yachts/:id/contract-studio",
    destination: "/yachts/:id",
    permanent: false,
  });

  // Redirects run before routing; the retired pages must also be deleted.
  assert.equal(existsSync(new URL("app/contracts", root)), false);
  assert.equal(existsSync(new URL("app/yachts/[id]/contract-studio", root)), false);
});

test("menus, dashboard, yacht home and crew workspace no longer offer contracts", () => {
  for (const path of [
    "app/components/AccountMenu.tsx",
    "app/components/AuthenticatedTopBar.tsx",
    "app/[lang]/dashboard/DashboardPage.tsx",
    "app/[lang]/yachts/[id]/YachtPage.tsx",
    "app/[lang]/yachts/[id]/crew/YachtCrewPage.tsx",
    "app/[lang]/crew/tasks/MyDeckPage.tsx",
    "app/[lang]/invitations/[token]/InvitationPage.tsx",
    "app/[lang]/find-crew/[crewId]/PublicCrewProfile.tsx",
    "app/[lang]/yacht-os/page.tsx",
    "app/[lang]/YachtOsSection.tsx",
  ]) {
    const source = read(path);
    assert.doesNotMatch(source, /["'`]\/contracts\b/, `${path} links to /contracts`);
    assert.doesNotMatch(source, /contract-studio/, `${path} links to Contract Studio`);
    assert.doesNotMatch(source, /Contract Studio|AssignedContractDocument|CaptainContractArchive/, path);
  }
  assert.doesNotMatch(read("app/robots.ts"), /"\/contracts"/);
});

test("no application code reads or writes the contract tables", () => {
  for (const file of [...sourceFiles("app/"), ...sourceFiles("scripts/")]) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /\b(?:yacht|crew)_contracts\b/, file);
  }
});

test("Yacht-OS keeps the remaining modules in their original order", () => {
  const source = read("app/[lang]/yacht-os/page.tsx");
  assert.match(
    source,
    /const moduleNames = \["Crew Command", "Checklist System", "IMO Crew List", "Document Vault", "Expiry Alerts"\];/,
  );
  assert.match(
    source,
    /const moduleScreens: ScreenKey\[\] = \["crew", "checklists", "imo", "documents", "alerts"\];/,
  );
  assert.doesNotMatch(read("app/[lang]/yacht-os/ProductScreen.tsx"), /contracts/);
  assert.equal(existsSync(new URL("public/media/yacht-os-screens-v4/contracts-en.jpg", root)), false);
  assert.equal(existsSync(new URL("public/media/yacht-os-screens-v4/contracts-tr.jpg", root)), false);
});
