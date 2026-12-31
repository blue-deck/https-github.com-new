import assert from "node:assert/strict";
import test from "node:test";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const android = "Mozilla/5.0 (Linux; Android 16; K) Chrome/143.0.0.0 Mobile";
const iPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)";

/** The choice of a photo on this device, and which field it has opened. */
function picker(t, userAgent, { most = 1 } = {}) {
  const before = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    value: { userAgent, maxTouchPoints: 5 },
    configurable: true,
  });
  t.after(() => Object.defineProperty(globalThis, "navigator", before));

  const { react, show } = stage();
  const taken = [];
  const told = [];
  const opened = [];
  const { usePhotosPicker } = loadModule(
    "app/components/ui/usePhotoPicker.tsx",
    {
      react,
      "app/components/LanguageProvider.tsx": {
        useLanguage: () => ({ language: "tr" }),
      },
      "app/components/ui/Dialog.tsx": { Dialog: "dialog" },
      "app/components/ui/Button.tsx": { Button: "button" },
      "app/components/ui/Page.tsx": { Stack: "div" },
      "app/lib/feedback.ts": { notify: { error: (text) => told.push(text) } },
      "app/lib/photoUpload.ts": {
        photoInputAccept: "image/jpeg,.heic",
        preparePhotoUpload: async (file) => file,
      },
    },
  );
  const part = show(() =>
    usePhotosPicker((photos) => taken.push(photos), { most }),
  );
  const fields = () => {
    const found = partsOf(part.now.input).filter(
      ({ type }) => type === "input",
    );
    for (const { props } of found) {
      props.ref.current ??= {
        click: () => opened.push(props.capture || "library"),
      };
    }
    return found;
  };
  fields();
  return {
    taken,
    told,
    opened,
    fields,
    open: () => part.now.open(),
    question: () =>
      partsOf(part.now.input).find(({ type }) => type === "dialog"),
    press(name) {
      partsOf(part.now.input)
        .find(({ type, props }) => type === "button" && props.children === name)
        .props.onClick();
    },
  };
}

test("an Android phone is asked: the camera or the gallery", (t) => {
  const photo = picker(t, android);
  assert.equal(photo.question(), undefined);
  photo.open();
  assert.equal(photo.question().props.title, "Fotoğraf ekle");
  assert.deepEqual(photo.opened, []);
  photo.press("Fotoğraf çek");
  assert.deepEqual(photo.opened, ["environment"]);
  assert.equal(photo.question(), undefined);

  photo.open();
  photo.press("Galeriden seç");
  assert.deepEqual(photo.opened, ["environment", "library"]);
  photo.open();
  photo.question().props.onClose();
  assert.equal(photo.question(), undefined);
});

test("an iPhone offers both by itself", (t) => {
  const photo = picker(t, iPhone);
  photo.open();
  assert.deepEqual(photo.opened, ["library"]);
  assert.equal(photo.question(), undefined);
});

test("a photo from the camera is taken like any other", async (t) => {
  const photo = picker(t, android, { most: 2 });
  const [library, camera] = photo.fields();
  assert.equal(library.props.multiple, true);
  assert.equal(camera.props.accept, "image/*");
  const file = (name, type = "image/jpeg") => new File(["x"], name, { type });
  for (const field of [library, camera]) {
    const target = { files: [file("1.jpg"), file("2.jpg"), file("3.jpg")] };
    field.props.onChange({ target });
    assert.equal(target.value, "", "the same photo can be chosen again");
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(
      photo.taken.pop().map(({ name }) => name),
      ["1.jpg", "2.jpg"],
    );
  }
  camera.props.onChange({ target: { files: [file("a.txt", "text/plain")] } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(photo.taken.length, 0);
  assert.match(photo.told[0], /Bu fotoğraf kullanılamadı/);
});
