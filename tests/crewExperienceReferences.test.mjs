import assert from "node:assert/strict";
import test from "node:test";
import { countExperienceReferences } from "../app/lib/crewExperienceReferences.ts";

const id = (number) => `00000000-0000-4000-8000-00000000000${number}`;

test("only references that stand at one of the experiences are counted", () => {
  // Two yachts may carry the same name, so the name says nothing.
  const experiences = [
    { id: id(1), yacht_name: "Aurora" },
    { id: id(2), yacht_name: "Aurora" },
  ];
  const count = (...references) =>
    countExperienceReferences(experiences, references);
  assert.equal(count(), 0);
  assert.equal(
    count({ crew_experience_id: id(1) }, { crew_experience_id: id(2) }),
    2,
  );
  assert.equal(
    count(
      { crew_experience_id: id(9), vessel: "Aurora" },
      { crew_experience_id: null, vessel: "Aurora" },
      { crew_experience_id: "Aurora" },
      {},
    ),
    0,
  );
  assert.equal(countExperienceReferences([{}], [{}]), 0);
});
