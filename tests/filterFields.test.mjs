import assert from "node:assert/strict";
import test from "node:test";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

/** A field in use, with what it has said to the form around it. */
function open(path, name, props, language = "en") {
  const { react, show } = stage();
  const field = loadModule(path, {
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language }),
    },
  })[name];
  let value = props.value;
  const drawn = show(() =>
    field({
      ...props,
      value,
      onChange: (next) => {
        value = next;
      },
    }),
  );
  return {
    get value() {
      return value;
    },
    /** All elements as they are after the last change. */
    get parts() {
      drawn.again();
      return partsOf(drawn.now);
    },
  };
}

const text = (node) =>
  Array.isArray(node)
    ? node.map(text).join("")
    : typeof node === "string"
      ? node
      : node?.props
        ? text(node.props.children)
        : "";

const length = (value, language) => {
  const field = open(
    "app/components/ui/RangeField.tsx",
    "RangeField",
    { label: "Length", unit: "m", minimum: 0, maximum: 200, step: 5, value },
    language,
  );
  const handle = (side) =>
    field.parts.find((part) => part.props.id?.endsWith(`-${side}`)).props;
  const said = () => {
    const [group] = field.parts;
    return text(
      partsOf(group.props.label).find((part) => part.type === "output"),
    );
  };
  return {
    field,
    handle,
    said,
    move: (side, to) => handle(side).onChange({ target: { value: `${to}` } }),
  };
};

test("a range says nothing while both handles stand at their ends", () => {
  const { field, move, said, handle } = length({ from: null, to: null });
  assert.equal(said(), "Any");
  assert.equal(handle("from").value, 0);
  assert.equal(handle("to").value, 200);
  move("from", 40);
  assert.deepEqual(field.value, { from: 40, to: null });
  assert.equal(said(), "At least 40 m");
  move("to", 60);
  assert.deepEqual(field.value, { from: 40, to: 60 });
  assert.equal(said(), "40–60 m");
  move("from", 0);
  assert.deepEqual(field.value, { from: null, to: 60 });
  assert.equal(said(), "Up to 60 m");
  move("to", 200);
  assert.deepEqual(field.value, { from: null, to: null });
});

test("the handles of a range cannot pass each other", () => {
  const { field, move, said, handle } = length({ from: 40, to: 60 }, "tr");
  move("from", 90);
  assert.deepEqual(field.value, { from: 60, to: 60 });
  assert.equal(said(), "60 m");
  move("to", 20);
  assert.deepEqual(field.value, { from: 60, to: 60 });
  // Both at the upper end: the lower one lies on top and can still be moved.
  move("to", 200);
  move("from", 200);
  assert.deepEqual(field.value, { from: 200, to: null });
  assert.equal(handle("from")["data-above"], true);
  assert.equal(said(), "En az 200 m");
  assert.equal(handle("from")["aria-valuetext"], "200 m");
  assert.equal(handle("to")["aria-valuetext"], "Sınır yok");
});

const choices = (values, more = {}) => {
  const field = open("app/components/ui/Choices.tsx", "Choices", {
    label: "Position",
    options: values.map((value) => ({ value, label: value })),
    value: [],
    ...more,
  });
  const buttons = () => field.parts.filter((part) => part.type === "button");
  return {
    field,
    buttons,
    press: (label) =>
      buttons()
        .find((part) => text(part).includes(label))
        .props.onClick(),
  };
};

test("a short list of choices is tapped on the page", () => {
  const { field, buttons, press } = choices(["Deck", "Interior", "Galley"], {
    maximum: 2,
  });
  press("Galley");
  press("Deck");
  // In the order of the list, whatever was tapped first.
  assert.deepEqual(field.value, ["Deck", "Galley"]);
  assert.deepEqual(
    buttons().map((part) => [part.props["aria-pressed"], part.props.disabled]),
    [
      [true, false],
      [false, true],
      [true, false],
    ],
  );
  press("Deck");
  assert.deepEqual(field.value, ["Galley"]);
});

test("an answer that is no longer on the list stands in nobody's way", () => {
  const given = { maximum: 2, value: ["Steam engine", "Deck"] };
  const { field, buttons, press } = choices(["Deck", "Interior"], given);
  assert.deepEqual(
    buttons().map((part) => part.props.disabled),
    [false, false],
  );
  press("Interior");
  assert.deepEqual(field.value, ["Deck", "Interior"]);
  const other = choices(["Deck", "Interior"], given);
  other.press("Deck");
  assert.deepEqual(other.field.value, []);
});

test("a long list of choices opens in a window of its own", () => {
  const positions = Array.from({ length: 13 }, (_, index) => `No ${index}`);
  const { field, buttons, press } = choices(positions, { value: ["No 7"] });
  assert.deepEqual(
    buttons().map((part) => part.props["aria-label"]),
    ["Remove No 7", "Choose Position"],
  );
  press("Change");
  const list = field.parts.find((part) => part.props.onToggle).props;
  assert.deepEqual(list.value, ["No 7"]);
  list.onToggle("No 3");
  assert.deepEqual(field.value, ["No 3", "No 7"]);
  field.parts.find((part) => part.props.onToggle).props.onClose();
  assert.equal(
    field.parts.some((part) => part.props.onToggle),
    false,
  );
});
