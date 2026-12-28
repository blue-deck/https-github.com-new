import assert from "node:assert/strict";
import test from "node:test";
import { buttons, drawing, readable, signedIn } from "./helpers/drawing.mjs";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { userId, person } = signedIn("crew");
const link = "/api/photos/my-photo";
const withPhoto = { ...person, photo: link };

/**
 * The photo of a member on the dashboard, with what the file store and the
 * server answer. `choose()` is a photo from the library, `press(name)` one of
 * its buttons.
 */
function ownPhoto(
  shown,
  { uploadError = null, answer = { photo: link }, handle } = {},
) {
  const { react, show } = stage();
  const made = {
    stored: [],
    removed: [],
    requests: [],
    changes: [],
    loadedAgain: [],
    told: [],
  };
  const bucket = {
    async upload(path) {
      made.stored.push(path);
      return { error: uploadError && { message: uploadError } };
    },
    async remove(paths) {
      made.removed.push(...paths);
    },
  };
  const database = {
    "app/lib/supabase.ts": { supabase: { storage: { from: () => bucket } } },
  };
  const memberApi = loadModule("app/lib/memberApi.ts", database);
  let choose;
  let opened = 0;
  const { OwnPhoto } = loadModule("app/components/OwnPhoto.tsx", {
    ...database,
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/lib/accountAccess.ts": { accountAddress: "/api/account" },
    "app/lib/memberApi.ts": {
      ...memberApi,
      async memberApi(address, { method, body }) {
        made.requests.push([method, address, body?.path]);
        if (answer instanceof Error) throw answer;
        return answer;
      },
      changeMemberData: (address, change) =>
        made.changes.push([address, change({ ...shown })]),
      refreshMemberData: (address) => made.loadedAgain.push(address),
    },
    "app/lib/feedback.ts": {
      notify: {
        success: (text) => made.told.push(["success", text]),
        error: (text) => made.told.push(["error", text]),
      },
    },
    "app/components/ui/usePhotoPicker.tsx": {
      usePhotoPicker: (onPhoto) => {
        choose = onPhoto;
        return { preparing: false, open: () => (opened += 1), input: null };
      },
    },
  });
  const part = show(() =>
    OwnPhoto({ ref: handle, userId, person: shown, onProfile: true }),
  );
  /** Every element of what is shown, also those handed over as `footer`. */
  const all = (node) => {
    if (Array.isArray(node)) return node.flatMap(all);
    if (!node?.props) return [];
    return [node, ...all(node.props.children), ...all(node.props.footer)];
  };
  return {
    ...made,
    get opened() {
      return opened;
    },
    get dialog() {
      return all(part.now).some(({ props }) => props.onClose);
    },
    press(name) {
      const button = all(part.now).find(
        ({ props }) =>
          props.onClick && [props["aria-label"], props.children].includes(name),
      );
      assert.ok(button, `There is a button "${name}"`);
      button.props.onClick();
    },
    choose: async () => {
      choose(new File(["x"], "me.jpg", { type: "image/jpeg" }));
      await new Promise((resolve) => setTimeout(resolve, 5));
    },
    refused: (status) => new memberApi.MemberApiError("No.", status, ""),
  };
}

test("without a photo one tap opens the camera or the library", async () => {
  const mine = ownPhoto(person);
  mine.press("Add your photo");
  assert.equal(mine.opened, 1);
  assert.equal(mine.dialog, false);

  await mine.choose();
  // Every type of account may store files in its own folder.
  assert.equal(mine.stored.length, 1);
  assert.match(mine.stored[0], new RegExp(`^${userId}/dashboard-.+\\.jpg$`));
  assert.deepEqual(mine.requests, [
    ["PUT", "/api/account/photo", mine.stored[0]],
  ]);
  // The menu shows it at once as well.
  assert.deepEqual(mine.changes, [["/api/account", withPhoto]]);
  // The profile counts a photo among what makes it complete.
  assert.deepEqual(mine.loadedAgain, ["/api/crew/profile"]);
  assert.deepEqual(mine.told, [["success", "Your photo was saved."]]);
});

test("the page can open the photo from elsewhere", () => {
  const without = { current: null };
  const first = ownPhoto(person, { handle: without });
  without.current.open();
  assert.deepEqual([first.opened, first.dialog], [1, false]);

  const handle = { current: null };
  const mine = ownPhoto(withPhoto, { handle });
  handle.current.open();
  assert.deepEqual([mine.opened, mine.dialog], [0, true]);
});

test("a photo is looked at before it is changed or removed", async () => {
  const mine = ownPhoto(withPhoto, { answer: { photo: "" } });
  mine.press("Your photo");
  assert.equal(mine.opened, 0);
  assert.equal(mine.dialog, true);
  mine.press("Change");
  assert.equal(mine.opened, 1);
  mine.press("Remove");
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(mine.requests, [
    ["DELETE", "/api/account/photo", undefined],
  ]);
  assert.deepEqual(mine.changes, [["/api/account", person]]);
  assert.equal(mine.dialog, false);
});

test("a photo that cannot be stored changes nothing", async () => {
  const full = ownPhoto(withPhoto, {
    uploadError: "The storage limit has been reached.",
  });
  await full.choose();
  assert.deepEqual(full.told, [
    ["error", "There is no room for another photo. Delete one first."],
  ]);
  const broken = ownPhoto(withPhoto, { uploadError: "row-level security" });
  await broken.choose();
  assert.deepEqual(broken.told, [
    ["error", "The photo could not be uploaded. Please try again."],
  ]);
  for (const { requests, changes } of [full, broken]) {
    assert.deepEqual([requests, changes], [[], []]);
  }
});

test("a photo that was not accepted leaves the one before", async () => {
  const { refused } = ownPhoto(person);
  const mine = ownPhoto(withPhoto, { answer: refused(500) });
  await mine.choose();
  assert.deepEqual(mine.changes, []);
  assert.equal(mine.told[0][0], "error");
});

test("the photo, the initials or nothing yet", () => {
  const draw = (shown) =>
    drawing().draw("app/components/PersonPhoto.tsx", "PersonPhoto", {
      person: shown,
    });
  assert.match(
    draw(withPhoto),
    /<img src="\/api\/photos\/my-photo\?size=small"/,
  );
  assert.equal(readable(draw(person)), "EK");
  assert.equal(readable(draw({ ...person, name: "" })), "M");
  assert.equal(readable(draw(null)), "");
});

test("the menu button is there while the account is being loaded", () => {
  const menu = (account) =>
    drawing({ account }).draw(
      "app/components/site/MemberTools.tsx",
      "MemberTools",
      { userId },
    );
  for (const account of [
    { status: "checking", person: null, capabilities: null },
    signedIn("crew"),
  ]) {
    assert.ok(buttons(menu(account)).includes("Open account menu"));
  }
});
