import assert from "node:assert/strict";
import test from "node:test";
import { drawing, readable } from "./helpers/drawing.mjs";

const draw = (path, name, props) => drawing().draw(path, name, props);

test("what can be done stands where it is needed on a narrow screen", () => {
  const order = (props) =>
    readable(
      draw("app/components/ui/Page.tsx", "Columns", {
        head: "Head",
        side: "Side",
        children: "Rest",
        ...props,
      }),
    );
  assert.equal(order(), "Head Rest Side");
  assert.equal(order({ sideFirst: true }), "Head Side Rest");
});

test("details without a value are left out", () => {
  const html = draw("app/components/ui/Card.tsx", "Facts", {
    items: [
      { label: "Position", value: "Chef" },
      { label: "Rate", value: "" },
      null,
      { label: "Flag", value: null },
    ],
  });
  assert.equal(readable(html), "Position Chef");
  assert.equal(html.match(/<dt>/g).length, 1);
});

test("short words are read together with what they are about", () => {
  const html = draw("app/components/ui/Card.tsx", "Tags", {
    groups: [
      { label: "Languages", items: ["English", "Turkish"] },
      // The same word twice, as somebody may have typed it.
      { label: "Skills", items: ["Silver service", "Silver service"] },
    ],
  });
  assert.equal(
    readable(html),
    "Languages English Turkish Skills Silver service Silver service",
  );
  const [first, second] = [...html.matchAll(/<h3 id="([^"]+)"/g)].map(
    ([, id]) => id,
  );
  assert.notEqual(first, second);
  assert.ok(html.includes(`aria-labelledby="${first}"`));
  assert.ok(html.includes(`aria-labelledby="${second}"`));
});
