import assert from "node:assert/strict";
import test from "node:test";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

/** A window on a page, and what has the focus there. */
function openWindow(t) {
  class Part {
    isConnected = true;
    focus() {
      document.activeElement = this;
    }
  }
  const body = new Part();
  const dialog = Object.assign(new Part(), {
    showModal() {},
    close() {},
    querySelector: () => null,
  });
  const before = {
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
  };
  Object.assign(globalThis, {
    document: { body, activeElement: body },
    HTMLElement: Part,
  });
  t.after(() => Object.assign(globalThis, before));

  const { react, show } = stage();
  const { Dialog } = loadModule("app/components/ui/Dialog.tsx", {
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "tr" }),
    },
    "app/lib/pageScroll.ts": { holdPageScroll: () => () => {} },
  });
  let busy = false;
  const shown = show(
    () => Dialog({ title: "Kişi ekle", busy, onClose() {} }),
    () => dialog,
  );
  return {
    dialog,
    body,
    field: new Part(),
    other: new Part(),
    saves(now) {
      busy = now;
      shown.again();
    },
  };
}

test("after saving everybody goes on where they were", (t) => {
  const { dialog, body, field, saves } = openWindow(t);
  assert.equal(document.activeElement, dialog);
  field.focus();
  saves(true);
  // The browser takes the focus from a field that is switched off.
  body.focus();
  saves(false);
  assert.equal(document.activeElement, field);
});

test("nobody is called back who has gone on meanwhile", (t) => {
  const { body, field, other, saves } = openWindow(t);
  field.focus();
  saves(true);
  other.focus();
  saves(false);
  assert.equal(document.activeElement, other);

  // What is no longer there cannot be gone back to.
  field.focus();
  saves(true);
  field.isConnected = false;
  body.focus();
  saves(false);
  assert.equal(document.activeElement, body);
});

test("the Enter key in a window sends no form around it", (t) => {
  class Input {
    constructor(form) {
      this.form = form;
    }
  }
  globalThis.HTMLInputElement = Input;
  t.after(() => delete globalThis.HTMLInputElement);
  const { react, show } = stage();
  const { Dialog } = loadModule("app/components/ui/Dialog.tsx", {
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "tr" }),
    },
  });
  const { onKeyDown } = show(() => Dialog({ title: "" })).now.props;
  const outside = {};
  const inside = {};
  const held = (key, target) => {
    let count = 0;
    onKeyDown({
      key,
      target,
      currentTarget: { contains: (form) => form === inside },
      preventDefault: () => (count += 1),
    });
    return count === 1;
  };
  assert.equal(held("Enter", new Input(outside)), true);
  assert.equal(held(" ", new Input(outside)), false);
  assert.equal(held("Enter", new Input(inside)), false);
  assert.equal(held("Enter", new Input(null)), false);
  // A button is pressed with the same key.
  assert.equal(held("Enter", {}), false);
});
