import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const asModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;

async function loadNextConfig() {
  const output = ts.transpileModule(read("next.config.ts"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText.replaceAll(
    '"./app/lib/supabaseConfig"',
    JSON.stringify(new URL("app/lib/supabaseConfig.ts", root).href),
  );
  return (await import(asModule(output))).default;
}

function sourceFiles(directory) {
  return readdirSync(new URL(directory, root), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:ts|tsx|mjs|js)$/.test(entry.name))
    .map((entry) => `${entry.parentPath ?? entry.path}/${entry.name}`);
}

test("retired contract URLs redirect instead of returning 404", async () => {
  const config = await loadNextConfig();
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
    "app/dashboard/page.tsx",
    "app/yachts/[id]/page.tsx",
    "app/yachts/[id]/crew/page.tsx",
    "app/crew/tasks/page.tsx",
    "app/invitations/[token]/page.tsx",
    "app/find-crew/[crewId]/PublicCrewProfile.tsx",
    "app/yacht-os/page.tsx",
    "app/YachtOsSection.tsx",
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
  const source = read("app/yacht-os/page.tsx");
  assert.match(
    source,
    /const moduleNames = \["Crew Command", "Checklist System", "IMO Crew List", "Document Vault", "Expiry Alerts"\];/,
  );
  assert.match(
    source,
    /const moduleScreens: ScreenKey\[\] = \["crew", "checklists", "imo", "documents", "alerts"\];/,
  );
  assert.doesNotMatch(read("app/yacht-os/ProductScreen.tsx"), /contracts/);
  assert.equal(existsSync(new URL("public/media/yacht-os-screens-v4/contracts-en.jpg", root)), false);
  assert.equal(existsSync(new URL("public/media/yacht-os-screens-v4/contracts-tr.jpg", root)), false);
});
