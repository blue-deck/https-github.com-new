import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../app/yachts/[id]/crew/page.tsx", import.meta.url), "utf8");
const parsed = ts.createSourceFile("page.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function elements(root, tagName) {
  const found = [];
  (function visit(node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(parsed) === tagName) found.push(node);
    ts.forEachChild(node, visit);
  })(root);
  return found;
}

function attribute(element, name) {
  return element.openingElement.attributes.properties
    .find((property) => ts.isJsxAttribute(property) && property.name.getText(parsed) === name)
    ?.initializer?.getText(parsed);
}

// LanguageProvider translates option text in the DOM. Without an explicit value
// the browser submits that translated text ("Günlük"), which silently turns
// recurrence off because only Daily, Weekly and Monthly are recognised.
test("checklist frequency options submit canonical values in every language", () => {
  const selects = elements(parsed, "select").filter((select) => attribute(select, "value") === "{frequency}");
  assert.ok(selects.length > 0);
  for (const select of selects) {
    const options = elements(select, "option");
    assert.equal(options.length, 1);
    assert.equal(attribute(options[0], "value"), "{item}");
  }
});

test("no option on the crew operations page relies on its translatable text as a value", () => {
  const options = elements(parsed, "option");
  assert.ok(options.length > 0);
  for (const option of options) {
    assert.ok(attribute(option, "value") !== undefined, option.getText(parsed));
  }
});
