import assert from "node:assert/strict";
import test from "node:test";
import { settle } from "./helpers/device.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const start = { name: "Mert", languages: [{ name: "English" }], photo: "" };

/**
 * A window with a form as somebody uses it. `answer` is what happens when it
 * is saved, and `sure` what somebody says when they are asked.
 */
function open({ answer = async () => {}, sure = true, ...more } = {}) {
  const { react, show } = stage();
  const memberApi = loadModule("app/lib/memberApi.ts", {
    "app/lib/supabase.ts": { supabase: {} },
  });
  let fields;
  let shown;
  const dialog = {
    sent: [],
    said: [],
    asked: [],
    closed: 0,
    /** What the window itself is told. */
    get window() {
      return shown.now.props;
    },
    /** What the fields in it work with. */
    get fields() {
      return fields;
    },
    get failure() {
      return partsOf(shown.now).find(({ type }) => type.name === "FormError")
        .props.message;
    },
    button: (name) =>
      partsOf(shown.now.props.footer).find(
        ({ props }) => props.children === name,
      )?.props,
    async save() {
      shown.now.props.onSubmit();
      await settle();
    },
  };
  const { FormDialog, textsFor } = loadModule("app/components/FormDialog.tsx", {
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/lib/memberApi.ts": memberApi,
    "app/lib/feedback.ts": {
      notify: { success: (text) => dialog.said.push(text) },
      confirmAction: async (question) => {
        dialog.asked.push(question.title);
        return sure;
      },
    },
  });
  shown = show(() =>
    FormDialog({
      title: "Basics",
      start,
      check: ({ name }) =>
        textsFor(name ? [] : ["name", "other"], { name: "Enter a name." }),
      send: async (form, changed) => {
        dialog.sent.push(changed);
        await answer(memberApi.MemberApiError);
      },
      done: "Saved.",
      onClose: () => (dialog.closed += 1),
      children: (parts) => ((fields = parts), null),
      ...more,
    }),
  );
  return dialog;
}

test("what is wrong is said once somebody tries to save", async () => {
  const dialog = open();
  dialog.fields.set("name", "");
  assert.equal(dialog.fields.problem("name"), undefined);
  await dialog.save();
  assert.equal(dialog.fields.problem("name"), "Enter a name.");
  // A field without a text of its own is marked all the same.
  assert.equal(dialog.fields.problem("other"), "Please check this.");
  assert.equal(dialog.failure, "Please correct what is marked in red.");
  assert.deepEqual([dialog.sent, dialog.closed], [[], 0]);

  // From then on it follows what is typed.
  dialog.fields.set("name", "Elif");
  assert.equal(dialog.fields.problem("name"), undefined);
  assert.equal(dialog.failure, "");
  await dialog.save();
  assert.deepEqual(dialog.sent, [{ name: "Elif" }]);
  assert.deepEqual([dialog.said, dialog.closed], [["Saved."], 1]);
});

test("only what is not as before is sent", async () => {
  const dialog = open();
  dialog.fields.set("languages", [{ name: "English" }, { name: "Turkish" }]);
  dialog.fields.set("name", "Elif");
  dialog.fields.set("name", "Mert");
  await dialog.save();
  assert.deepEqual(dialog.sent, [
    { languages: [{ name: "English" }, { name: "Turkish" }] },
  ]);

  const untouched = open();
  await untouched.save();
  assert.deepEqual(
    [untouched.sent, untouched.said, untouched.closed],
    [[], [], 1],
  );
});

test("the window knows whether something would be lost", () => {
  const dialog = open();
  assert.equal(dialog.window.unsaved, false);
  dialog.fields.set("photo", new File(["x"], "me.jpg"));
  assert.equal(dialog.window.unsaved, true);
  dialog.fields.set("photo", "");
  assert.equal(dialog.window.unsaved, false);
  dialog.fields.set("name", "Elif");
  assert.equal(dialog.window.unsaved, true);
  // Whoever says "cancel" means it.
  dialog.button("Cancel").onClick();
  assert.equal(dialog.closed, 1);
});

test("a refusal keeps the window open with everything in it", async () => {
  let failing = true;
  const dialog = open({
    answer: async (MemberApiError) => {
      if (failing) throw new MemberApiError("Refused.", 409, "full");
    },
    explain: (error) => (error.code === "full" ? "It is full." : undefined),
  });
  dialog.fields.set("name", "Elif");
  await dialog.save();
  assert.equal(dialog.failure, "It is full.");
  assert.equal(dialog.fields.form.name, "Elif");
  assert.deepEqual([dialog.said, dialog.closed], [[], 0]);
  assert.equal(dialog.window.busy, false);

  failing = false;
  await dialog.save();
  assert.deepEqual([dialog.failure, dialog.closed], ["", 1]);

  // Without a better text the usual one is shown.
  const other = open({
    answer: async (MemberApiError) => {
      throw new MemberApiError("Too many requests.", 429, "rate_limited");
    },
  });
  other.fields.set("name", "Elif");
  await other.save();
  assert.equal(other.failure, "Too many requests.");
});

test("while something is saved nothing else happens", async () => {
  let saved;
  const dialog = open({ answer: () => new Promise((done) => (saved = done)) });
  dialog.fields.set("name", "Elif");
  await dialog.save();
  assert.equal(dialog.window.busy, true);
  assert.equal(dialog.fields.disabled, true);
  assert.equal(dialog.button("Save").pending, true);
  await dialog.save();
  assert.equal(dialog.sent.length, 1);
  saved();
  await settle();
  assert.equal(dialog.closed, 1);
});

test("a photo that is still being made ready is waited for", async () => {
  const dialog = open();
  dialog.fields.set("name", "Elif");
  dialog.fields.onPreparing(true);
  assert.equal(dialog.fields.preparing, true);
  assert.equal(dialog.button("Save").disabled, true);
  await dialog.save();
  assert.deepEqual(dialog.sent, []);
  // It can be given up at any time.
  assert.equal(dialog.button("Cancel").disabled, false);
  dialog.fields.onPreparing(false);
  await dialog.save();
  assert.equal(dialog.sent.length, 1);
});

test("something is deleted only after a clear yes", async () => {
  let removed = 0;
  const removal = {
    title: "Delete this experience?",
    text: "This cannot be undone.",
    done: "It was deleted.",
    send: async () => (removed += 1),
  };
  const unsure = open({ removal, sure: false });
  unsure.button("Delete").onClick();
  await settle();
  assert.deepEqual(unsure.asked, ["Delete this experience?"]);
  assert.deepEqual([removed, unsure.closed], [0, 0]);

  const sure = open({ removal });
  assert.equal(sure.button("Cancel"), undefined);
  sure.button("Delete").onClick();
  await settle();
  assert.deepEqual([removed, sure.closed], [1, 1]);
  assert.deepEqual(sure.said, ["It was deleted."]);
  assert.deepEqual(sure.sent, []);
});
