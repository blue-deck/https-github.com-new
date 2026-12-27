import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function elements(root, tagName, sourceFile) {
  const found = [];
  (function visit(node) {
    if (
      ts.isJsxElement(node) &&
      node.openingElement.tagName.getText(sourceFile) === tagName
    )
      found.push(node);
    ts.forEachChild(node, visit);
  })(root);
  return found;
}

// The page translator changes the text of an option in the document. Without an
// explicit value the browser would then submit the translated text.
test("no select option in the app relies on its translatable text as a value", () => {
  const root = new URL("../", import.meta.url).pathname;
  let checked = 0;
  for (const path of globSync("app/**/*.tsx", { cwd: root })) {
    const file = ts.createSourceFile(
      path,
      readFileSync(root + path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    for (const option of elements(file, "option", file)) {
      checked += 1;
      const hasValue = option.openingElement.attributes.properties.some(
        (property) =>
          ts.isJsxAttribute(property) &&
          property.name.getText(file) === "value",
      );
      assert.ok(hasValue, `${path}: ${option.getText(file)}`);
    }
  }
  assert.ok(checked > 20);
});
