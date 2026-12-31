import assert from "node:assert/strict";
import test from "node:test";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { formatMoney } = loadModule("app/lib/numbers.ts");

test("what was corrected before another attempt is kept", async () => {
  const { react, show } = stage();
  const sent = [];
  const { useRecordSaver } = loadModule("app/lib/useRecordSaver.ts", {
    react,
    "app/lib/memberApi.ts": {
      memberApi: async (address, { method, body }) =>
        sent.push([method, address, body]),
    },
  });
  const { save, wasTried } = show(() => useRecordSaver()).now;
  assert.equal(await save("/records", "X1", { amount: 125 }), false);
  assert.deepEqual([wasTried("X1"), wasTried("X2")], [true, false]);
  // The photo did not arrive; meanwhile the amount was corrected.
  assert.equal(await save("/records", "X1", { amount: 1250 }), true);
  assert.deepEqual(sent, [
    ["POST", "/records", { amount: 125, id: "X1" }],
    ["POST", "/records", { amount: 1250, id: "X1" }],
    ["PATCH", "/records/X1", { amount: 1250 }],
  ]);
});

test("no two currencies look the same", () => {
  const { expenseCurrencies } = loadModule("app/lib/yachtExpenses.ts");
  for (const language of ["en", "tr"]) {
    const shown = expenseCurrencies.map((currency) =>
      formatMoney(5, currency, language),
    );
    assert.equal(new Set(shown).size, shown.length, shown.join(" "));
  }
});
