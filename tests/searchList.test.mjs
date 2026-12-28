import assert from "node:assert/strict";
import test from "node:test";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const settle = () => new Promise((resolve) => setImmediate(resolve));
const minutes = (count) => count * 60 * 1000;

/** A part of a list: its entries, how many there are, where the rest is. */
const part = (entries, total = entries.length, cursor = null) => ({
  entries,
  total,
  cursor,
});
/** What the server has put into the page for this search. */
const withPage = (search, ...page) => ({ search, page: part(...page) });
const read = (said) => (Array.isArray(said?.entries) ? said : null);

/**
 * A browser with pages that show a list. `answer(parameters)` is what the
 * server says: a part of the list or the number of an error.
 */
function browser(t, answer = () => part([])) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (address, { headers, signal }) => {
    asked.push(
      headers.Authorization ? [address, headers.Authorization] : address,
    );
    const { searchParams } = new URL(address, "https://bluedeck.local");
    const said = await answer(searchParams);
    signal?.throwIfAborted();
    return typeof said === "number"
      ? new Response("", { status: said })
      : Response.json(said);
  });
  const { react, show } = stage();
  let account = { status: "signed-out", userId: "" };
  const { useSearchList } = loadModule("app/lib/searchList.ts", {
    react,
    "app/lib/accountAccess.ts": { useAccountAccess: () => account },
    "app/lib/supabase.ts": {
      supabase: {
        auth: {
          getSession: async () => ({
            data: { session: { access_token: account.userId } },
          }),
        },
      },
    },
  });
  return {
    asked,
    signIn: (userId) => (account = { status: "ready", userId }),
    open(search, first = null) {
      let wanted = search;
      const page = show(() =>
        useSearchList({ address: "/api/jobs", search: wanted, first, read }),
      );
      return {
        ...page,
        get now() {
          return page.now;
        },
        look(next) {
          wanted = next;
          page.again();
        },
      };
    },
  };
}

test("what came with the page is shown without asking again", async (t) => {
  const { open, asked } = browser(t);
  const page = open("q=chef", withPage("q=chef", ["Chef"], 30, "next"));
  assert.equal(page.now.state, "ready");
  assert.deepEqual(page.now.entries, ["Chef"]);
  assert.equal(page.now.total, 30);
  assert.equal(page.now.hasMore, true);
  await settle();
  assert.deepEqual(asked, []);
});

test("a page that came without its list asks for it, and again on request", async (t) => {
  const answers = [503, "<html>", part(["Chef"])];
  const page = browser(t, () => answers.shift()).open("");
  for (let round = 0; round < 2; round += 1) {
    assert.equal(page.now.state, "loading");
    await settle();
    assert.equal(page.now.state, "error");
    page.now.retry();
  }
  await settle();
  assert.equal(page.now.state, "ready");
  assert.deepEqual(page.now.entries, ["Chef"]);
});

test("the list stays while the next search is on its way", async (t) => {
  const { open, asked } = browser(t, (wanted) => part([wanted.get("q")]));
  const page = open("", withPage("", ["Chef", "Bosun"], 40, "next"));
  page.look("q=bosun");
  assert.equal(page.now.searching, true);
  assert.equal(page.now.state, "ready");
  assert.deepEqual(page.now.entries, ["Chef", "Bosun"]);
  // The rest of the former list is not what is looked for any more.
  assert.equal(page.now.hasMore, false);
  await settle();
  assert.equal(page.now.searching, false);
  assert.deepEqual(page.now.entries, ["bosun"]);
  assert.deepEqual(asked, ["/api/jobs?q=bosun"]);
});

test("only the last search counts, however late the others are answered", async (t) => {
  const waiting = {};
  const { open } = browser(
    t,
    (wanted) =>
      new Promise((answer) => {
        const word = wanted.get("q");
        waiting[word] = () => answer(part([word]));
      }),
  );
  const page = open("", withPage("", []));
  page.look("q=che");
  await settle();
  page.look("q=chef");
  await settle();
  waiting.chef();
  await settle();
  waiting.che();
  await settle();
  assert.deepEqual(page.now.entries, ["chef"]);
});

test("a search that fails says so and can be tried again", async (t) => {
  let answer = 503;
  const { open } = browser(t, () => answer);
  const page = open("", withPage("", ["Chef"]));
  page.look("q=bosun");
  await settle();
  assert.equal(page.now.state, "error");
  assert.equal(page.now.searching, false);
  answer = part(["Bosun"]);
  page.now.retry();
  await settle();
  assert.equal(page.now.state, "ready");
  assert.deepEqual(page.now.entries, ["Bosun"]);
});

test("the rest of the list comes on request, also after a failed try", async (t) => {
  const answers = [503, part(["Bosun"], 2)];
  const { open, asked } = browser(t, () => answers.shift());
  const page = open("q=deck", withPage("q=deck", ["Chef"], 2, "a+b"));
  page.now.showMore();
  assert.equal(page.now.more, "loading");
  // Pressing twice asks once.
  page.now.showMore();
  await settle();
  assert.equal(page.now.more, "failed");
  assert.deepEqual(page.now.entries, ["Chef"]);
  page.now.showMore();
  await settle();
  assert.equal(page.now.more, "");
  assert.deepEqual(page.now.entries, ["Chef", "Bosun"]);
  assert.equal(page.now.hasMore, false);
  assert.deepEqual(asked, Array(2).fill("/api/jobs?q=deck&cursor=a%2Bb"));
});

test("a list that has changed in the meantime begins anew", async (t) => {
  const { open, asked } = browser(t, (wanted) =>
    wanted.has("cursor") ? 400 : part(["New", "Chef"], 60, "newer"),
  );
  const page = open("", withPage("", ["Chef"], 50, "older"));
  page.now.showMore();
  await settle();
  await settle();
  assert.deepEqual(page.now.entries, ["New", "Chef"]);
  assert.equal(page.now.more, "");
  assert.equal(page.now.hasMore, true);
  assert.deepEqual(asked, ["/api/jobs?cursor=older", "/api/jobs"]);
});

test("a member gets the list in their own name while the first one stays", async (t) => {
  let answer = 503;
  const { open, asked, signIn } = browser(t, () => answer);
  const page = open("", withPage("", ["Chef", "Blocked"]));
  signIn("elif");
  page.again();
  assert.equal(page.now.searching, false);
  await settle();
  // Only the second look has failed.
  assert.equal(page.now.state, "ready");
  assert.deepEqual(page.now.entries, ["Chef", "Blocked"]);
  answer = part(["Chef"]);
  page.now.retry();
  await settle();
  assert.deepEqual(page.now.entries, ["Chef"]);
  assert.deepEqual(asked, Array(2).fill(["/api/jobs", "Bearer elif"]));

  // Whoever signs in after them does not get their list.
  signIn("mert");
  answer = part(["Chef", "Bosun"]);
  page.again();
  await settle();
  assert.deepEqual(asked.at(-1), ["/api/jobs", "Bearer mert"]);
  assert.deepEqual(page.now.entries, ["Chef", "Bosun"]);
});

test("who comes back finds the list as they left it", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const { open, asked } = browser(t, (wanted) =>
    wanted.has("cursor") ? part(["Bosun"], 2) : part(["Newest", "Chef"]),
  );
  const first = withPage("", ["Chef"], 2, "next");
  const before = open("", first);
  before.now.showMore();
  await settle();
  before.leave();

  t.mock.timers.tick(minutes(9));
  const after = open("", first);
  assert.deepEqual(after.now.entries, ["Chef", "Bosun"]);
  await settle();
  assert.equal(asked.length, 1);
  after.leave();

  // After a while there may be something new.
  t.mock.timers.tick(minutes(11));
  const later = open("", first);
  assert.equal(later.now.state, "ready");
  await settle();
  assert.deepEqual(later.now.entries, ["Newest", "Chef"]);
  assert.equal(asked.length, 2);
});
