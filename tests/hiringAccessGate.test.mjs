import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const requireDependency = createRequire(import.meta.url);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function load(path, mocks = {}) {
  const compiled = ts.transpileModule(read(path), {
    fileName: path,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", compiled)(
    (specifier) => mocks[specifier] ?? requireDependency(specifier),
    loaded,
    loaded.exports,
  );
  return loaded.exports;
}

const gate = load("app/components/HiringAccessGate.tsx", {
  "next/link": { __esModule: true, default: (props) => React.createElement("a", props) },
  "../lib/supabase": { supabase: {} },
  "./LanguageProvider": { useLanguage: () => ({ language: "en" }) },
  "../lib/employerAccess": load("app/lib/employerAccess.ts", {
    "./marketplaceCapabilities": load("app/lib/marketplaceCapabilities.ts"),
  }),
});

const yachtId = "yacht-1";
const payload = (access) => ({ ok: true, yachts: [{ id: "other", access: { status: "verified" } }, { id: yachtId, access }] });

function render(status, overrides = {}) {
  return renderToStaticMarkup(React.createElement(gate.HiringAccessPanel, {
    state: { kind: "request", status },
    language: "en", role: "captain", note: "", busy: false, message: "",
    onRoleChange() {}, onNoteChange() {}, onSubmit() {}, onRefresh() {},
    ...overrides,
  }));
}

test("access is resolved for the open yacht, never from another verified yacht", () => {
  assert.deepEqual(gate.resolveHiringAccess(payload(null), yachtId), { kind: "request", status: "none" });
  for (const status of ["pending", "rejected", "suspended"]) {
    assert.deepEqual(gate.resolveHiringAccess(payload({ status }), yachtId), { kind: "request", status });
  }
  assert.deepEqual(gate.resolveHiringAccess(payload({ status: "verified" }), yachtId), { kind: "open" });
});

test("managers who do not own the yacht keep the invitation form", () => {
  assert.deepEqual(gate.resolveHiringAccess({ ok: true, yachts: [] }, yachtId), { kind: "open" });
  assert.deepEqual(gate.resolveHiringAccess(null, yachtId), { kind: "open" });
});

test("only new and rejected requests can be submitted", () => {
  for (const status of ["none", "rejected"]) assert.match(render(status), /type="submit"/);
  for (const status of ["pending", "suspended"]) assert.doesNotMatch(render(status), /<form|type="submit"/);
  assert.match(render("pending"), /Refresh status/);
  for (const status of ["rejected", "suspended"]) assert.match(render(status), /href="\/contact"/);
  assert.match(render("none", { role: "" }), /<button type="submit" disabled=""/);
  assert.match(render("none", { busy: true }), /Sending request…/);
});

test("the Turkish form submits canonical role values", () => {
  const html = render("none", { language: "tr" });
  assert.match(html, /İşe alım erişimi iste/);
  for (const [role, label] of [["captain", "Kaptan"], ["owner", "Yat sahibi"], ["management", "Yat yönetimi"]]) {
    assert.match(html, new RegExp(`<option value="${role}"[^>]*>${label}</option>`));
  }
});

test("the gate wraps the invitation form and candidate pages link to it", () => {
  const crewPage = read("app/yachts/[id]/crew/page.tsx");
  const wrapped = crewPage.slice(crewPage.indexOf("<HiringAccessGate yachtId={yachtId}>"), crewPage.indexOf("</HiringAccessGate>"));
  assert.match(wrapped, /void addCrew\(\)/);
  const invitePanel = read("app/find-crew/[crewId]/InviteCrewPanel.tsx");
  assert.match(invitePanel, /\/yachts\/\$\{encodeURIComponent\(accessRequestYacht\)\}\/crew/);
});
