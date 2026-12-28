import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buttons, drawing, links, readable } from "./helpers/drawing.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const member = "11111111-1111-4111-8111-111111111111";
const refused = { data: null, error: { code: "XX000", message: "Private" } };

/** The route that deletes an account, with what the database answers. */
function deletion(answers) {
  const order = [];
  const later = [];
  const database = fakeDatabase(
    {},
    {
      onRpc: (name) => {
        order.push(name);
        const answer =
          typeof answers[name] === "function" ? answers[name]() : answers[name];
        return answer?.error ? answer : { data: answer, error: null };
      },
    },
  );
  const route = loadModule("app/api/account/deletion/route.ts", {
    ...signedInMocks(database),
    "next/server": { NextResponse: Response, after: (job) => later.push(job) },
    // The job posts of the account are gone too.
    "next/cache": { revalidatePath: () => order.push("home page") },
    "app/lib/storageDeletionServer.ts": {
      drainStorageDeletions: async () => order.push("files"),
    },
  });
  return {
    order,
    database,
    remove: (body = { password: "Aegean-7" }, userId = member) =>
      route.POST(memberRequest("POST", { userId, body })),
    /** Does what the route left for after its answer. */
    finish: () => Promise.all(later.map((job) => job())),
  };
}

const check = "bluedeck_check_account_password";
const remove = "bluedeck_delete_account";

test("an account is deleted after the right password, its files right after", async () => {
  const api = deletion({
    [check]: "correct",
    [remove]: { ok: true, files: 3 },
  });
  const response = await api.remove();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  assert.deepEqual(await response.json(), { deleted: true });
  assert.deepEqual(api.database.rpcs, [
    { name: check, args: { p_user_id: member, p_password: "Aegean-7" } },
    { name: remove, args: { p_user_id: member } },
  ]);

  // The member does not wait for the files.
  assert.deepEqual(api.order, [check, remove, "home page"]);
  await api.finish();
  assert.deepEqual(api.order, [check, remove, "home page", "files"]);
});

test("without the right password nothing is deleted", async (t) => {
  t.mock.method(console, "error", () => {});
  for (const [answer, status, code] of [
    ["wrong", 403, "wrong_password"],
    ["too_many", 429, "too_many_passwords"],
    ["unavailable", 409, "no_password"],
    // Whatever the database may say one day: only "correct" is a yes.
    [null, 403, "wrong_password"],
    [refused, 500, undefined],
  ]) {
    const api = deletion({ [check]: answer, [remove]: { ok: true } });
    const response = await api.remove();
    assert.equal(response.status, status, String(code));
    assert.equal((await response.json()).code, code);
    await api.finish();
    assert.deepEqual(api.order, [check], String(code));
  }

  for (const body of [{}, { password: "" }, { password: 7 }]) {
    const api = deletion({ [check]: "correct" });
    assert.equal((await api.remove(body)).status, 400);
    assert.deepEqual(api.order, []);
  }
  const visitor = deletion({ [check]: "correct" });
  assert.equal((await visitor.remove(undefined, "")).status, 401);
  assert.deepEqual(visitor.order, []);
});

test("a deletion that failed is never reported as done", async (t) => {
  t.mock.method(console, "error", () => {});
  for (const [answer, status] of [
    [refused, 500],
    [null, 500],
    [{ ok: false, reason: "administrator" }, 409],
  ]) {
    const api = deletion({ [check]: "correct", [remove]: answer });
    const response = await api.remove();
    assert.equal(response.status, status);
    assert.equal((await response.json()).ok, false);
    await api.finish();
    assert.deepEqual(api.order, [check, remove]);
  }
  // Another tab was faster.
  const gone = deletion({
    [check]: "correct",
    [remove]: { ok: false, reason: "not_found" },
  });
  assert.equal((await gone.remove()).status, 200);
});

test("a deletion that collides with somebody else's work starts over", async (t) => {
  t.mock.method(console, "error", () => {});
  // The number of times it goes wrong, how it ends, and how often it is tried.
  for (const [code, collisions, status, attempts] of [
    ["23503", 1, 200, 2],
    ["40P01", 2, 200, 3],
    ["55P03", 9, 500, 3],
    ["57014", 9, 500, 1],
  ]) {
    let left = collisions;
    const api = deletion({
      [check]: "correct",
      [remove]: () =>
        left-- > 0 ? { data: null, error: { code } } : { ok: true },
    });
    assert.equal((await api.remove()).status, status, code);
    assert.deepEqual(
      api.order.filter((step) => step !== "home page"),
      [check, ...Array(attempts).fill(remove)],
      code,
    );
  }
});

const account = (role, yachts = 0) => ({
  name: "Elif Kaya",
  email: "elif@example.invalid",
  newEmail: null,
  role,
  position: "",
  ties: {
    yachts,
    openJobPosts: 0,
    yachtsOnBoard: 0,
    openApplications: 0,
    teamLinks: 0,
  },
});

const question = (language, role, yachts) =>
  drawing({ language }).draw(
    "app/[lang]/settings/DeleteAccountDialog.tsx",
    "DeleteAccountDialog",
    { account: account(role, yachts), onCopy() {}, onClose() {} },
  );

test("who deletes an account reads first what goes with it", () => {
  const crew = readable(question("en", "crew"));
  assert.match(crew, /This cannot be undone/);
  assert.match(crew, /your profile, CV, photos and documents/);
  assert.doesNotMatch(crew, /yachts?\b.*crew list|job posts/);

  const captain = readable(question("en", "captain", 2));
  assert.match(captain, /your profile, CV/);
  assert.match(captain, /your 2 yachts with crew list/);
  assert.match(captain, /your job posts/);

  const owner = readable(question("tr", "owner", 1));
  assert.match(owner, /yatınız; ekip listesi/);
  assert.doesNotMatch(owner, /CV/);

  const html = question("tr", "captain", 1);
  for (const use of ["username", "current-password"]) {
    assert.match(html, new RegExp(`autoComplete="${use}"`, "i"), use);
  }
  for (const action of ["Verilerimi indir", "Hesabım kalsın", "Hesabımı sil"]) {
    assert.ok(buttons(html).includes(action), action);
  }
});

test("the page after the deletion says goodbye without a login", () => {
  const page = drawing({ language: "tr" });
  const html = page.draw(
    "app/[lang]/account-deleted/AccountDeleted.tsx",
    "AccountDeleted",
  );
  assert.match(readable(html), /Hesabınız silindi/);
  assert.deepEqual(links(html), [["Ana sayfaya git", "/"]]);
  assert.deepEqual(page.requested, []);
});

test("the public page names the buttons that exist", () => {
  const { accountDeletionContent } = loadModule(
    "app/[lang]/account-deletion/content.ts",
  );
  for (const language of ["en", "tr"]) {
    const site = drawing({
      language,
      answers: { "/api/account": account("crew") },
    });
    const known = [
      site.draw("app/[lang]/settings/AccountSettings.tsx", "AccountSettings"),
      site.draw("app/[lang]/login/LoginForm.tsx", "LoginForm", { siteKey: "" }),
    ]
      .map(readable)
      .join(" ");
    const named = [
      ...JSON.stringify(accountDeletionContent[language]).matchAll(
        /“([^”]+)”/g,
      ),
    ].map(([, name]) => name);
    assert.ok(named.length >= 4, language);
    for (const name of named) assert.ok(known.includes(name), name);
  }
});

test("an employer reads that a person of a joint application is gone", () => {
  const { applicantName, isDeletedAccount } = loadModule(
    "app/lib/jobLabels.ts",
  );
  assert.equal(applicantName("Deleted account", "tr"), "Silinmiş hesap");
  assert.equal(applicantName("Deleted account", "en"), "Deleted account");
  assert.equal(applicantName("Elif Kaya", "tr"), "Elif Kaya");
  assert.equal(isDeletedAccount("Elif Kaya"), false);
  // The name the database leaves behind.
  const migration = readFileSync(
    new URL(
      "../supabase/migrations/20261231100000_account_deletion_and_export.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const [, left] = migration.match(/member_name_snapshot = '([^']+)'/);
  assert.equal(isDeletedAccount(left), true);
});
