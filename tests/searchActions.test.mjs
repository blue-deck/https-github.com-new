import assert from "node:assert/strict";
import test from "node:test";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const files = {
  "/jobs": ["app/[lang]/jobs/JobSearch.tsx", "JobSearch"],
  "/find-crew": ["app/[lang]/find-crew/CrewSearch.tsx", "CrewSearch"],
};
const surroundings = {
  "next/link": { __esModule: true, default: "a" },
  "app/components/LanguageProvider.tsx": {
    useLanguage: () => ({ language: "tr" }),
  },
  "app/lib/supabase.ts": { supabase: {} },
};

/**
 * A search page in use. Its address changes at once, what is drawn follows a
 * moment later: here on `follow()`.
 */
function use(t, address, account = { status: "checking", capabilities: null }) {
  const [path, search = ""] = address.split("?");
  const place = { search: search && `?${search}` };
  let followed = place.search;
  const { react, show } = stage();
  const [file, name] = files[path];
  const page = loadModule(file, {
    ...surroundings,
    react,
    "next/navigation": {
      useSearchParams: () => new URLSearchParams(followed),
      useRouter: () => ({}),
    },
    "app/lib/accountAccess.ts": { useAccountAccess: () => account },
    "app/lib/searchList.ts": {
      useSearchList: () => ({ state: "ready", entries: [], total: 0 }),
    },
  });
  globalThis.window = {
    location: place,
    history: {
      replaceState: (_state, _title, to) => {
        assert.equal(to.split("?")[0], path);
        place.search = to.slice(path.length);
      },
    },
    scrollTo: () => {},
  };
  t.after(() => delete globalThis.window);
  const drawn = show(() => page[name]({ first: null }));
  const having = (prop) =>
    partsOf(drawn.now).find((part) => part.props[prop])?.props;
  return {
    get address() {
      return decodeURIComponent(place.search);
    },
    get page() {
      return having("onSearch");
    },
    get filters() {
      return having("onApply");
    },
    follow() {
      followed = place.search;
      drawn.again();
    },
  };
}

test("whoever is faster than the page loses nothing of the search", (t) => {
  const jobs = use(t, "/jobs?q=refit&position=Chef&position=Bosun");
  const before = jobs.page;
  before.chosen[0].remove();
  before.chosen[1].remove();
  assert.equal(jobs.address, "?q=refit");
  before.sort.onChange("salary_highest");
  before.onSearch("deck");
  assert.equal(
    jobs.address,
    "?q=deck&salaryCurrency=EUR&salaryPeriod=month&sort=salary_highest",
  );
  jobs.follow();
  assert.equal(jobs.page.query, "deck");
  assert.deepEqual(
    jobs.page.chosen.map((filter) => filter.label),
    ["EUR / ay"],
  );
  jobs.page.onClear();
  assert.equal(jobs.address, "");
});

test("the window with filters leaves the word in the field alone", (t) => {
  for (const [path, chosen, address] of [
    [
      "/jobs",
      { employmentTypes: ["seasonal"] },
      "?q=chef&employmentType=seasonal",
    ],
    ["/find-crew", { hasPhoto: true }, "?q=chef&photo=1"],
  ]) {
    delete globalThis.window;
    const search = use(t, `${path}?q=cook`);
    assert.equal(search.filters, undefined);
    search.page.onOpenFilters();
    const { filters, onApply } = search.filters;
    assert.equal(filters.query, "cook");
    // Sent together with the press on the button that opened the window.
    search.page.onSearch("chef");
    onApply({ ...filters, ...chosen });
    assert.equal(search.address, address);
    assert.equal(search.filters, undefined);
  }
});

test("personal filters wait in the address until the account is known", (t) => {
  const crew = use(t, "/find-crew?position=Chef&gender=Female&smoker=No");
  assert.deepEqual(
    crew.page.chosen.map((filter) => filter.label),
    ["Şef"],
  );
  crew.page.chosen[0].remove();
  assert.equal(crew.address, "?gender=Female&smoker=No");
  crew.follow();
  crew.page.onOpenFilters();
  crew.filters.onApply({ ...crew.filters.filters, hasPhoto: true });
  assert.equal(crew.address, "?gender=Female&smoker=No&photo=1");

  delete globalThis.window;
  const captain = use(t, "/find-crew?photo=1&gender=Female&smoker=No", {
    status: "ready",
    capabilities: { canSeeCrewPersonalDetails: true },
  });
  assert.deepEqual(
    captain.page.chosen.map((filter) => filter.label),
    ["Fotoğraflı", "Kadın", "Sigara içmiyor"],
  );
});

/** The field for words and the button beside it. */
function searchBar(query = "") {
  const { react, show } = stage();
  const { SearchPage } = loadModule("app/components/search/SearchPage.tsx", {
    ...surroundings,
    react,
  });
  const done = [];
  const props = {
    title: "",
    placeholder: "Pozisyon",
    chosen: [
      { id: "photo", label: "Fotoğraflı", remove: () => done.push("removed") },
    ],
    query,
    onSearch: (word) => done.push(word),
    onClear: () => done.push("cleared"),
    onOpenFilters: () => done.push("filters"),
    list: { state: "ready", entries: [], total: 0 },
    count: String,
  };
  const page = show(() => SearchPage(props));
  const part = (tree, name) =>
    partsOf(tree.now).find(({ type }) => (type.name || type) === name).props;
  const { type: Bar } = partsOf(page.now).find(
    ({ type }) => type.name === "SearchBar",
  );
  const bar = show(() => Bar(part(page, "SearchBar")));
  return {
    done,
    page: (name) => part(page, name),
    get text() {
      return part(bar, "SearchInput").value;
    },
    type: (text) => part(bar, "SearchInput").onChange(text),
    enter: () =>
      part(bar, "form").onSubmit({
        preventDefault() {},
        currentTarget: { querySelector: () => null },
      }),
    openFilters: () => part(bar, "button").onClick(),
    /** The address of the page says something else now. */
    arrives(word) {
      props.query = word;
      page.again();
      bar.again();
    },
  };
}

test("a typed word is sent with the Enter key and with the filters", () => {
  const search = searchBar();
  search.type(" chef ");
  search.enter();
  assert.deepEqual(search.done.splice(0), ["chef"]);
  search.arrives("chef");
  search.openFilters();
  assert.deepEqual(search.done.splice(0), ["filters"]);
  search.type("bosun");
  search.openFilters();
  assert.deepEqual(search.done.splice(0), ["bosun", "filters"]);
});

test("the field keeps what is typed while the page follows", () => {
  const search = searchBar("chef");
  // The little cross, and at once the next word.
  search.type("");
  assert.deepEqual(search.done.splice(0), [""]);
  search.type("b");
  search.arrives("");
  assert.equal(search.text, "b");
  search.type("bosun");
  search.enter();
  search.type("bosun de");
  search.arrives("bosun");
  assert.equal(search.text, "bosun de");
  // Everything was cleared beside the field, or somebody went back.
  search.arrives("");
  assert.equal(search.text, "");
  search.arrives("cook");
  assert.equal(search.text, "cook");
});

test("the focus stays on the page when the pressed button goes away", () => {
  const search = searchBar();
  const focused = [];
  search.page("h2").ref.current = { focus: (how) => focused.push(how) };
  const { filters, onRemove, onClear } = search.page("Chosen");
  onRemove(filters[0]);
  onClear();
  assert.deepEqual(search.done, ["removed", "cleared"]);
  assert.deepEqual(focused, Array(2).fill({ preventScroll: true }));
});

test("the Enter key in a window sends no form around it", (t) => {
  class Input {
    constructor(form) {
      this.form = form;
    }
  }
  globalThis.HTMLInputElement = Input;
  t.after(() => delete globalThis.HTMLInputElement);
  const { react, show } = stage();
  const { Dialog } = loadModule("app/components/ui/Dialog.tsx", {
    ...surroundings,
    react,
  });
  const { onKeyDown } = show(() => Dialog({ title: "" })).now.props;
  const outside = {};
  const inside = {};
  const held = (key, target) => {
    let count = 0;
    onKeyDown({
      key,
      target,
      currentTarget: { contains: (form) => form === inside },
      preventDefault: () => (count += 1),
    });
    return count === 1;
  };
  assert.equal(held("Enter", new Input(outside)), true);
  assert.equal(held(" ", new Input(outside)), false);
  assert.equal(held("Enter", new Input(inside)), false);
  assert.equal(held("Enter", new Input(null)), false);
  // A button is pressed with the same key.
  assert.equal(held("Enter", {}), false);
});
