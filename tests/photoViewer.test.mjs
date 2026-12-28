import assert from "node:assert/strict";
import test from "node:test";
import { buttons, drawing } from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const three = ["one", "two", "three"].map((name) => ({
  link: `/api/photos/${name}`,
}));
const width = 400;

/** The photos over the screen of a phone. */
function viewer({ photos = three, first, language = "en" } = {}) {
  const { react, show } = stage();
  const { PhotoViewer } = loadModule("app/components/ui/Photos.tsx", {
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language }),
    },
  });
  const moves = [];
  const onClose = () => moves.push("closed");
  const screen = show(
    () => PhotoViewer({ photos, first, onClose }),
    () => ({ clientWidth: width, scrollTo: (to) => moves.push(to) }),
  );
  const parts = () => partsOf(screen.now).map(({ props }) => props);
  const strip = () => parts().find((props) => "data-autofocus" in props);
  const button = (label) => parts().find((props) => props.label === label);
  return {
    moves,
    strip,
    button,
    title: () => screen.now.props.title,
    close: () => screen.now.props.onClose(),
    names: () => parts().flatMap(({ alt }) => alt || []),
    place: () => {
      const place = parts().find((props) => props["aria-live"]);
      return place && place.children.join("");
    },
    /** The strip has come to rest at a photo, or stands between two. */
    stands: (at) =>
      strip().onScroll({
        currentTarget: { scrollLeft: at * width, clientWidth: width },
      }),
    press(key) {
      let used = false;
      parts()
        .find((props) => props.onKeyDown)
        .onKeyDown({ key, preventDefault: () => (used = true) });
      return used;
    },
  };
}

test("photos open at the one that was tapped", () => {
  const photos = viewer({ first: 1 });
  assert.deepEqual(photos.moves, [{ left: width, behavior: "instant" }]);
  assert.equal(photos.place(), "2 / 3");
  assert.equal(photos.title(), "Photos");
  assert.deepEqual(photos.names(), [
    "Photo 1 of 3",
    "Photo 2 of 3",
    "Photo 3 of 3",
  ]);
  photos.close();
  assert.equal(photos.moves.at(-1), "closed");
});

test("a finger moves on to the next photo", () => {
  const photos = viewer();
  photos.stands(0.4);
  assert.equal(photos.place(), "1 / 3");
  photos.stands(0.6);
  assert.equal(photos.place(), "2 / 3");
  // Pulled beyond the ends, as an iPhone allows.
  photos.stands(-0.7);
  photos.stands(2.7);
  assert.equal(photos.place(), "2 / 3");
});

test("buttons and arrow keys move on, also several times quickly", () => {
  const photos = viewer();
  photos.moves.length = 0;
  const next = () => photos.button("Next photo");
  const before = () => photos.button("Previous photo");
  assert.deepEqual([before().disabled, next().disabled], [true, false]);
  next().onClick();
  // The strip is still on its way.
  next().onClick();
  next().onClick();
  assert.deepEqual(photos.moves, [{ left: width }, { left: 2 * width }]);
  photos.stands(2);
  assert.deepEqual([before().disabled, next().disabled], [false, true]);

  assert.equal(photos.press("ArrowLeft"), true);
  assert.deepEqual(photos.moves.at(-1), { left: width });
  // A finger takes the strip somewhere else before it has arrived.
  photos.strip().onPointerDown();
  photos.stands(0);
  assert.equal(photos.press("ArrowRight"), true);
  assert.deepEqual(photos.moves.at(-1), { left: width });
  assert.equal(photos.press("Escape"), false);
});

test("a single photo has nothing to move on to", () => {
  const [photo] = three;
  const single = viewer({
    photos: [{ ...photo, label: "Kanıt fotoğrafı" }],
    language: "tr",
  });
  assert.equal(single.title(), "Kanıt fotoğrafı");
  assert.deepEqual(single.names(), ["Kanıt fotoğrafı"]);
  assert.equal(single.button("Sonraki fotoğraf"), undefined);
  assert.equal(single.place(), undefined);
});

/** What opens when a photo among others is tapped. */
function tapped(path, name, props, index) {
  const { react, show } = stage();
  const { [name]: Part } = loadModule(path, {
    react,
    "app/lib/supabase.ts": { supabase: {} },
    "next/link": { __esModule: true, default: "a", useLinkStatus: () => ({}) },
    "next/navigation": {},
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
  });
  const drawn = show(() => Part(props));
  const all = (kind) =>
    partsOf(drawn.now).filter(({ type }) => (type.name || type) === kind);
  const opened = () => all("PhotoViewer")[0]?.props;
  assert.equal(opened(), undefined);
  all("button")[index].props.onClick();
  const { photos, first } = opened();
  opened().onClose();
  assert.equal(opened(), undefined);
  return { photos, first };
}

test("small photos open large, with the others beside them", () => {
  const links = three.map(({ link }) => link);
  assert.deepEqual(
    tapped("app/components/ui/Photos.tsx", "PhotoGrid", { links }, 2),
    { photos: three, first: 2 },
  );
  const html = drawing({ language: "tr" }).draw(
    "app/components/ui/Photos.tsx",
    "PhotoGrid",
    { links },
  );
  assert.deepEqual(buttons(html), [
    "Fotoğrafı aç: 1 / 3",
    "Fotoğrafı aç: 2 / 3",
    "Fotoğrafı aç: 3 / 3",
  ]);
});

test("the photos of a task say what they are", () => {
  const path = "app/components/checklists/ChecklistParts.tsx";
  const task = {
    text: "Rinse the deck",
    beforePhoto: "/api/photos/before",
    afterPhoto: "/api/photos/after",
  };
  assert.deepEqual(tapped(path, "TaskPhotos", { task }, 1), {
    photos: [
      { link: "/api/photos/before", label: "Reference" },
      { link: "/api/photos/after", label: "Proof" },
    ],
    first: 1,
  });
  const draw = (change) =>
    drawing({ language: "tr" }).draw(path, "TaskPhotos", {
      task: { ...task, ...change },
    });
  assert.deepEqual(buttons(draw()), [
    "Örnek fotoğraf: Rinse the deck",
    "Kanıt fotoğrafı: Rinse the deck",
  ]);
  assert.deepEqual(buttons(draw({ beforePhoto: "" })), [
    "Kanıt fotoğrafı: Rinse the deck",
  ]);
  assert.equal(draw({ beforePhoto: "", afterPhoto: "" }), "");
});
