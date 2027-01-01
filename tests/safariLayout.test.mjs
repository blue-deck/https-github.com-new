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

test("on its side a phone shows nothing to read beside its camera", () => {
  const sheet = (name) => styles.find(({ path }) => path.endsWith(name)).text;
  const globals = sheet("globals.css");
  /** "34px var(--page-right)" in pixels, with these strips at the sides. */
  const pixels = (lengths, strips = {}) => {
    const call = /([\w-]*)\(([^()]*)\)/;
    let text = lengths;
    while (call.test(text)) {
      text = text.replace(call, (_, name, inside) => {
        if (name === "var") {
          return `(${globals.match(new RegExp(`${inside}:\\s*([^;]+);`))[1]})`;
        }
        if (name === "env") {
          return `${strips[inside.match(/left|right/)] || 0}px`;
        }
        const sums = inside
          .split(",")
          .map((sum) => Function(`return ${sum.replaceAll("px", "")}`)());
        return `${name in Math ? Math[name](...sums) : sums[0]}px`;
      });
    }
    return text.trim().split(/\s+/).map(parseFloat);
  };

  for (const [name, part] of [
    ["site.module.css", ".header"],
    ["site.module.css", ".tabs"],
    ["site.module.css", ".footer"],
    ["ui.module.css", ".page"],
    ["ui.module.css", ".filterChips"],
    ["ui.module.css", '.dialog[data-size="photos"] > .dialogHeader'],
    ["Photos.module.css", ".slide"],
    ["home.module.css", ".heroContent"],
    ["home.module.css", ".sections"],
    ["messages.module.css", ".page"],
    ["frame.module.css", ".frame:has(> .side)"],
    ["ImoCrewListPreview.module.css", ".viewport"],
  ]) {
    const paddings = [...sheet(name).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, words]) => words.trim().endsWith(part))
      .flatMap(([, , rule]) => rule.match(/\spadding:\s*([^;]+);/)?.[1] ?? [])
      // On paper the page itself has none.
      .filter((padding) => padding !== "0");
    assert.ok(paddings.length, `${name} ${part}`);
    for (const padding of paddings) {
      const sides = (strips) => {
        const [top, right = top, , left = right] = pixels(padding, strips);
        return { left, right };
      };
      const plain = sides();
      const where = `${name} ${part}: ${padding}`;
      const left = sides({ left: 62 });
      assert.ok(left.left >= 62 && left.right === plain.right, where);
      const right = sides({ right: 62 });
      assert.ok(right.right >= 62 && right.left === plain.left, where);
    }
  }

  // Where there is no camera, pages keep the distance they have always had.
  assert.deepEqual(pixels("var(--page-left) var(--page-right)"), [24, 24]);
  assert.match(globals, /767px\) \{\s*:root \{\s*--page-gutter: 16px;/);
  // A row that goes out to the edges of the screen takes back all of it.
  const [row] = kit.match(/^\.filterChips \{[^}]*\}/m);
  assert.match(row, /margin-right: calc\(var\(--page-right\) \* -1\);/);
  assert.match(row, /margin-left: calc\(var\(--page-left\) \* -1\);/);
});
