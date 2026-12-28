import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// The tests in a browser run in Chrome. These are the things in which Safari,
// and with it every iPhone, draws a page differently.

const root = new URL("../app/", import.meta.url);
const files = readdirSync(root, { recursive: true });
const read = (path) => readFileSync(new URL(path, root), "utf8");
const styles = files
  .filter((path) => path.endsWith(".css"))
  .map((path) => ({ path, text: read(path).replace(/\/\*[\s\S]*?\*\//g, "") }));
const kit = styles.find(({ path }) => path.endsWith("ui.module.css")).text;

test("a window is as high as what is in it", () => {
  for (const part of ["dialogForm", "dialogBody"]) {
    const [rule] = kit.match(new RegExp(`^\\.${part} \\{[^}]*\\}`, "m")) || [
      "",
    ];
    // "flex: 1" begins with no height at all, and Safari leaves it at that.
    assert.match(rule, /flex: 1 1 auto;/, part);
  }
});

test("nothing is made smaller with zoom", () => {
  // Safari does not let letters get smaller than nine pixels that way.
  for (const { path, text } of styles) {
    assert.doesNotMatch(
      text,
      /[\s;{]zoom:(?!\s*var\(--document-control-scale\))/,
      path,
    );
  }
});

test("a text field begins as tall as its rows", () => {
  const known = new Set(["3"]);
  for (const [, rows] of kit.matchAll(/textarea\[rows="(\d+)"\]/g)) {
    known.add(rows);
  }
  for (const path of files.filter((name) => name.endsWith(".tsx"))) {
    for (const [field, rows] of read(path).matchAll(
      /<textarea\b(?:[^<]|<(?!\/?[a-zA-Z]))*?rows=\{(\d+)\}/g,
    )) {
      // One row is for fields that look like a line; they stand on their own.
      if (rows === "1") continue;
      assert.ok(known.has(rows), `${path}: rows={${rows}} in ${field}`);
    }
  }
  for (const { path, text } of styles) {
    assert.doesNotMatch(text, /attr\([^)]*type\(/, path);
  }
});
