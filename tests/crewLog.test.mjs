import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const { crewLog } = loadModule("app/lib/crewLog.ts");

test("the crew log lists every stay and checklist, newest first", () => {
  const entries = crewLog(
    {
      yachts: [
        {
          yachtId: "a",
          name: "M/Y Aurora",
          position: "Deckhand",
          since: "2026-12-10",
        },
      ],
      pastYachts: [
        {
          yachtId: "b",
          name: "S/Y Boreas",
          position: "",
          since: "2026-05-01",
          until: "2026-10-31",
        },
        {
          yachtId: "c",
          name: "M/Y Without Dates",
          position: "",
          since: null,
          until: null,
        },
      ],
      checklists: [
        {
          id: "1",
          title: "Deck wash",
          yachtName: "M/Y Aurora",
          createdAt: "2026-12-11T08:00:00Z",
          completedAt: null,
        },
        {
          id: "2",
          title: "Tender check",
          yachtName: "M/Y Aurora",
          createdAt: "2026-12-12T08:00:00Z",
          completedAt: "2026-12-12T16:30:00Z",
        },
      ],
    },
    "en",
  );
  assert.deepEqual(
    entries.map((entry) => [entry.title, entry.detail]),
    [
      ["Checklist completed", "Tender check · M/Y Aurora"],
      ["Checklist received", "Tender check · M/Y Aurora"],
      ["Checklist received", "Deck wash · M/Y Aurora"],
      ["Joined the yacht", "M/Y Aurora · Deckhand"],
      ["Left the yacht", "S/Y Boreas"],
      ["Joined the yacht", "S/Y Boreas"],
    ],
  );
  assert.equal(new Set(entries.map((entry) => entry.id)).size, entries.length);
});
