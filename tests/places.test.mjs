import assert from "node:assert/strict";
import test from "node:test";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { placeLabel, placeWords } = loadModule("app/lib/places.ts");

test("a place names its country in the language of the reader", () => {
  for (const [place, en, tr] of [
    ["Bodrum, Turkey", "Bodrum, Turkey", "Bodrum, Türkiye"],
    ["Bodrum, Türkiye", "Bodrum, Turkey", "Bodrum, Türkiye"],
    ["Antibes, France", "Antibes, France", "Antibes, Fransa"],
    ["Antibes, Fransa", "Antibes, France", "Antibes, Fransa"],
    ["Dubai, UAE", "Dubai, UAE", "Dubai, BAE"],
    ["Dubai, United Arab Emirates", "Dubai, UAE", "Dubai, BAE"],
    [
      "Fort Lauderdale, United States",
      "Fort Lauderdale, United States",
      "Fort Lauderdale, ABD",
    ],
    [
      "Southampton, UK",
      "Southampton, United Kingdom",
      "Southampton, Birleşik Krallık",
    ],
    ["Türkiye", "Turkey", "Türkiye"],
    ["GREECE", "Greece", "Yunanistan"],
  ]) {
    assert.equal(placeLabel(place, "en"), en);
    assert.equal(placeLabel(place, "tr"), tr);
  }
});

test("a town that is called like its country is one of it", () => {
  assert.equal(placeLabel("Monaco, Monaco", "tr"), "Monako, Monako");
  assert.equal(placeLabel("Georgia, United States", "tr"), "Georgia, ABD");
  assert.equal(placeLabel("Batumi,Georgia", "tr"), "Batumi,Gürcistan");
});

test("what is no country stays as it was written", () => {
  for (const place of [
    "",
    "Mediterranean",
    "Göcek",
    "Palma / Antibes",
    "TBC,",
  ]) {
    assert.equal(placeLabel(place, "en"), place);
    assert.equal(placeLabel(place, "tr"), place);
  }
});

test("a place is found by its name in both languages", () => {
  const words = placeWords("Bodrum, Turkey");
  assert.match(words, /Bodrum, Turkey/);
  assert.match(words, /Bodrum, Türkiye/);
});

test("the field reads in the language of the page and keeps the English name", () => {
  const { react, show } = stage();
  const { LocationField } = loadModule("app/components/LocationField.tsx", {
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "tr" }),
    },
    "app/lib/useLocationSuggestions.ts": {
      useLocationSuggestions: () => ({
        suggestions: [{ key: "1", label: "Bodrum, Turkey", detail: "Muğla" }],
        searching: false,
      }),
    },
  });
  let value = "Antibes, France";
  const field = show(() =>
    LocationField({ control: {}, value, onChange: (place) => (value = place) }),
  );
  const shown = () => {
    field.again();
    return field.now.props;
  };
  assert.equal(shown().value, "Antibes, Fransa");

  // Nothing changes under the hands of somebody who writes.
  shown().onType("Bodrum, Turkey");
  assert.equal(shown().value, "Bodrum, Turkey");
  shown().onClose();
  assert.equal(shown().value, "Bodrum, Türkiye");

  const [option] = shown().options;
  assert.deepEqual(option, {
    key: "1",
    label: "Bodrum, Türkiye",
    detail: "Muğla",
  });
  shown().onSelect(0);
  assert.equal(value, "Bodrum, Turkey");
  assert.equal(shown().value, "Bodrum, Türkiye");
});
