import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { jobId } from "./helpers/jobs.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const jobPosts = loadModule("app/lib/jobPosts.ts");
const { publicJobSearchTaxonomy: lists } = loadModule(
  "app/lib/publicJobSearchConfig.ts",
);
const crewSearch = loadModule("app/lib/crewSearch.ts");
const { createDefaultPublicJobSearchFilters: anyJob } = loadModule(
  "app/lib/publicJobSearch.ts",
);
const anyCrew = crewSearch.defaultCrewSearchFilters;

const job = {
  id: jobId,
  position: "Stewardess",
  employmentType: "seasonal",
  candidateType: "couple",
  yachtType: "motor_yacht",
  yachtProgram: "charter",
  yachtLength: 45,
  yachtLengthUnit: "m",
  location: "Göcek, Türkiye",
  startDate: "2027-05-01",
  salary: { min: 2500, max: 3000, currency: "EUR", period: "month" },
  publishedAt: "2026-04-03T10:00:00Z",
};
const profile = {
  crewId: "3A77719F",
  displayName: "M•••• I••••",
  initials: "MI",
  profilePhotoUrl: "",
  currentPosition: "Stewardess",
  seekingPositions: [],
  location: "",
  nationality: "Germany",
  availabilityStatus: "Available",
  preferredLocations: [],
  employmentTypes: [],
  personalSkills: [],
  experienceYears: 3,
  yachtExperienceYears: 2.5,
  otherExperienceYears: 1,
  premiumProfile: true,
  memberSince: "",
};

const pages = {
  "/jobs": ["app/[lang]/jobs/JobSearch.tsx", "JobSearch", "WaitingJobSearch"],
  "/find-crew": [
    "app/[lang]/find-crew/CrewSearch.tsx",
    "CrewSearch",
    "WaitingCrewSearch",
  ],
};

/** A search page with the results the server has put into it. */
function open(address, entries, { language = "tr", account, ...more } = {}) {
  const [path, search = ""] = address.split("?");
  const { draw } = drawing({
    address,
    language,
    account,
    mocks: {
      "app/lib/devicePush.ts": { useDevicePush: () => "on" },
      "app/components/site/SiteFooter.tsx": { SiteFooter: () => null },
    },
  });
  const first = entries && {
    search,
    page: { entries, total: entries.length, cursor: null, ...more },
  };
  const [file, name] = pages[path];
  const html = draw(file, name, { first });
  return { html, text: readable(html), links: links(html) };
}

/** The choices of every list on the page, by the name of the field. */
const optionsOf = (html, tag) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "g"))]
    .map(([, content]) =>
      [...content.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)/g)].map(
        ([, value, label]) => [value, label],
      ),
    )
    .filter((options) => options.length);

test("Find Jobs shows what is looked for, how many posts there are and the posts", () => {
  const chef = open("/jobs?q=refit&position=Chef", [job], {
    total: 27,
    cursor: "next",
  });
  assert.match(chef.text, /Yat iş ilanları .*27 açık ilan/);
  assert.match(chef.html, /<input[^>]*value="refit"/);
  assert.deepEqual(
    buttons(chef.html).filter((name) => !/Kaydet|Temizle/.test(name)),
    [
      "Ara",
      "Filtreler 1",
      "Kaldır: Şef",
      "Hepsini temizle",
      "Daha fazla göster",
      "Haber ver",
    ],
  );
  assert.ok(
    chef.links.some(
      ([text, to]) => text === "Hostes" && to === `/jobs/${jobId}`,
    ),
  );
  assert.match(open("/jobs", [job], { language: "en" }).text, /1 open job /);
});

test("the posts can be put in another order", () => {
  const { html } = open("/jobs?sort=salary_lowest", null);
  assert.deepEqual(optionsOf(html, "select"), []);
  const [orders] = optionsOf(open("/jobs", [job]).html, "select");
  assert.deepEqual(orders, [
    ["newest", "En yeni"],
    ["start_soonest", "Başlangıcı en yakın"],
    ["salary_highest", "Maaşı en yüksek"],
    ["salary_lowest", "Maaşı en düşük"],
    ["yacht_length_desc", "Yatı en büyük"],
    ["yacht_length_asc", "Yatı en küçük"],
  ]);
});

test("a job card shows what the employer has filled in and nothing else", () => {
  const card = (change = {}, language = "tr") =>
    readable(
      drawing({ language }).draw("app/[lang]/jobs/JobCard.tsx", "JobCard", {
        job: { ...job, ...change },
      }),
    );
  assert.equal(
    card(),
    "Hostes Göcek, Türkiye Sezonluk Motor yat · 45 m Charter Başlangıç 1 May 2027 Çift veya ekip €2.500 – €3.000 / ay Yayın: 3 Nis 2026",
  );
  assert.equal(
    card({}, "en"),
    "Stewardess Göcek, Türkiye Seasonal Motor yacht · 45 m Charter Starts 1 May 2027 Couple or team €2,500 – €3,000 / month Posted 3 Apr 2026",
  );
  assert.equal(
    card({
      candidateType: "any",
      yachtType: null,
      yachtProgram: null,
      yachtLength: null,
      yachtLengthUnit: null,
      startDate: null,
      salary: null,
    }),
    "Hostes Göcek, Türkiye Sezonluk Yayın: 3 Nis 2026",
  );
});

test("Find Crew shows people without their full name", () => {
  const page = open("/find-crew?photo=1", [
    profile,
    { ...profile, crewId: "B" },
  ]);
  assert.match(page.text, /2 profil/);
  assert.match(page.html, /aria-label="Tam adı gizli"/);
  assert.match(
    page.text,
    /Hostes M•••• I•••• Müsait 🇩🇪 Almanya Yatta 2\+ yıl Yat dışında 1\+ yıl Eksiksiz profil/,
  );
  assert.ok(page.links.some(([, to]) => to === "/find-crew/3A77719F"));
  assert.ok(buttons(page.html).includes("Kaldır: Fotoğraflı"));

  // What is not known is left out.
  const bare = readable(
    drawing({ language: "tr" }).draw(
      "app/[lang]/find-crew/CrewCard.tsx",
      "CrewCard",
      {
        profile: {
          ...profile,
          currentPosition: "",
          nationality: "",
          availabilityStatus: "",
          yachtExperienceYears: 0,
          otherExperienceYears: 0,
          premiumProfile: false,
        },
      },
    ),
  );
  assert.equal(bare, "MI Yat mürettebatı M•••• I••••");
});

test("accounts with yachts find the people they have saved", () => {
  const saved = (account) =>
    open("/find-crew", [profile], { account }).links.some(
      ([text, to]) => text === "Kaydedilenler" && to === "/find-crew/saved",
    );
  assert.equal(saved(signedIn("captain")), true);
  assert.equal(saved(signedIn("crew")), false);
  assert.equal(saved(null), false);
});

test("a search by personal details is only there for accounts that hire", () => {
  const address = "/find-crew?photo=1&gender=Female&smoker=No";
  const removable = (account) =>
    buttons(open(address, [profile], { account }).html).filter((name) =>
      name.startsWith("Kaldır"),
    );
  assert.deepEqual(removable(null), ["Kaldır: Fotoğraflı"]);
  assert.deepEqual(removable(signedIn("crew")), ["Kaldır: Fotoğraflı"]);
  assert.deepEqual(removable(signedIn("captain")), [
    "Kaldır: Fotoğraflı",
    "Kaldır: Kadın",
    "Kaldır: Sigara içmiyor",
  ]);
});

test("an empty list says why it is empty", () => {
  for (const [address, nothing] of [
    ["/jobs", "Şu anda açık ilan yok"],
    ["/find-crew", "Henüz profil yok"],
  ]) {
    assert.match(open(address, []).text, new RegExp(nothing));
    const searched = open(`${address}?q=zzz`, []);
    assert.match(searched.text, /Bu aramaya uyan sonuç yok/);
    assert.ok(buttons(searched.html).includes("Hepsini temizle"));
    assert.doesNotMatch(searched.text, new RegExp(nothing));
  }
  const offers = (account) =>
    open("/jobs", [], { account }).links.some(([, to]) =>
      to.startsWith("/hiring/jobs/new"),
    );
  assert.equal(offers(signedIn("owner")), true);
  assert.equal(offers(signedIn("crew")), false);
});

test("the page looks the same while the results are still on their way", () => {
  for (const [address, account] of [
    ["/jobs", null],
    ["/jobs?q=refit&position=Chef&yachtFlag=FR", null],
    ["/find-crew", signedIn("captain")],
    ["/find-crew?q=refit&photo=1&gender=Female", null],
    ["/find-crew?q=refit&photo=1&gender=Female", signedIn("captain")],
  ]) {
    const [file, , waiting] = pages[address.split("?")[0]];
    const ready = open(address, null, { account }).html;
    const html = drawing({ address, language: "tr", account }).draw(
      file,
      waiting,
    );
    for (const page of [ready, html]) {
      assert.match(readable(page), /Aranıyor…/);
      assert.equal(page.match(/class="card waiting"/g).length, 6);
    }
    for (const part of [
      /<h1>([^<]*)<\/h1>/,
      /placeholder="([^"]*)"/,
      /<input[^>]*value="([^"]*)"/,
      /href="(\/find-crew\/saved)"/,
    ]) {
      assert.equal(html.match(part)?.[1], ready.match(part)?.[1], address);
    }
    assert.deepEqual(buttons(html), buttons(ready), address);
    // Nothing can be typed into it, because it would be lost in a moment.
    assert.match(html, /<div inert="">/);
  }
});

/** A window with filters in use; `sent` is what it hands over at the end. */
function filterWindow(path, name, props) {
  const sent = [];
  const { react, show } = stage();
  const parts = loadModule(path, {
    react,
    "next/link": { __esModule: true, default: "a" },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/lib/supabase.ts": { supabase: {} },
  });
  const drawn = show(() =>
    parts[name]({ ...props, onApply: (filters) => sent.push(filters) }),
  );
  const field = (label) => {
    const all = partsOf(drawn.now);
    const at = all.findIndex((part) => part.props.label === label);
    assert.ok(at >= 0, label);
    // The field itself, or the first thing inside that can be changed.
    return all.slice(at).find((part) => part.props.onChange).props;
  };
  const named = (label) =>
    partsOf(drawn.now).find((part) => part.props["aria-label"] === label).props;
  return {
    field,
    named,
    choose: (label, value) => field(label).onChange(value),
    type: (label, value) => field(label).onChange({ target: { value } }),
    clear: () => drawn.now.props.onClear(),
    send() {
      drawn.now.props.onApply();
      return sent.pop();
    },
  };
}
const jobFilters = (filters = {}) =>
  filterWindow("app/[lang]/jobs/JobFilters.tsx", "JobFilters", {
    filters: { ...anyJob(), ...filters },
  });
const crewFilters = (filters = {}, personal = true) =>
  filterWindow("app/[lang]/find-crew/CrewFilters.tsx", "CrewFilters", {
    filters: { ...anyCrew, ...filters },
    personal,
  });

test("the job filters hand over what was chosen, and only when they are sent", () => {
  const filters = jobFilters({ query: "refit", sort: "start_soonest" });
  assert.deepEqual(filters.send(), {
    ...anyJob(),
    query: "refit",
    sort: "start_soonest",
  });
  filters.choose("Position", ["Chef"]);
  filters.choose("Location", " Göcek ");
  filters.choose("Who is wanted", "team");
  filters.choose("Use of the yacht", "charter");
  filters.choose("Yacht length", { from: 40, to: null });
  assert.deepEqual(filters.send(), {
    ...anyJob(),
    query: "refit",
    sort: "start_soonest",
    positions: ["Chef"],
    location: "Göcek",
    candidateTypes: ["team", "couple"],
    yachtProgram: "charter",
    yachtLengthMinMetres: 40,
  });
  filters.choose("Who is wanted", "single");
  assert.deepEqual(filters.send().candidateTypes, ["individual"]);
  filters.choose("Who is wanted", "any");
  assert.deepEqual(filters.send().candidateTypes, []);

  // Clearing leaves the words and the order as they are.
  filters.clear();
  assert.deepEqual(filters.send(), {
    ...anyJob(),
    query: "refit",
    sort: "start_soonest",
  });
});

test("a currency only counts together with an amount or an order of salaries", () => {
  const paid = ({ salaryMin, salaryCurrency, salaryPeriod }) => [
    salaryMin,
    salaryCurrency,
    salaryPeriod,
  ];
  const filters = jobFilters();
  filters.named("Currency").onChange({ target: { value: "USD" } });
  assert.deepEqual(paid(filters.send()), [null, null, null]);
  filters.type("Salary, at least", "3,000");
  assert.equal(filters.field("Salary, at least").value, "3,000");
  assert.deepEqual(paid(filters.send()), [3000, "USD", "month"]);
  filters.named("Paid per").onChange({ target: { value: "day" } });
  filters.type("Salary, at least", "");
  assert.deepEqual(paid(filters.send()), [null, null, null]);

  const ordered = jobFilters({ sort: "salary_highest" });
  assert.deepEqual(paid(ordered.send()), [null, "EUR", "month"]);
});

test("the crew filters hand over what was chosen, and only when they are sent", () => {
  const filters = crewFilters({ query: "refit" });
  filters.choose("Position", ["Chef"]);
  filters.type("Can start", "In 1 week");
  filters.choose("Nationality", "TR");
  filters.type("Experience, at least", "3_years");
  filters.type("Gained", "yacht");
  filters.choose("Profile", ["hasPhoto", "hasTeamCouple"]);
  filters.type("Gender", "Female");
  assert.deepEqual(filters.send(), {
    ...anyCrew,
    query: "refit",
    positions: ["Chef"],
    availability: "In 1 week",
    nationality: "Turkey",
    minimumExperience: "3_years",
    experienceType: "yacht",
    hasPhoto: true,
    hasTeamCouple: true,
    gender: "Female",
  });
  assert.equal(filters.field("Nationality").value, "TR");
  filters.clear();
  assert.deepEqual(filters.send(), { ...anyCrew, query: "refit" });
});

test("job posts are searched by the same answers that describe them", () => {
  const html = drawing({ language: "tr" }).draw(
    "app/[lang]/jobs/JobFilters.tsx",
    "JobFilters",
    { filters: anyJob() },
  );
  const [currencies, periods] = optionsOf(html, "select");
  assert.deepEqual(
    currencies.map(([value]) => value),
    [...jobPosts.jobSalaryCurrencyOptions],
  );
  assert.deepEqual(
    periods.map(([value]) => value),
    [...jobPosts.jobSalaryPeriods],
  );
  const text = readable(html);
  for (const [values, name] of [
    [jobPosts.jobEmploymentTypes, jobPosts.formatJobEmploymentType],
    [jobPosts.jobYachtTypes, jobPosts.formatJobYachtType],
    [jobPosts.jobYachtPrograms, jobPosts.formatJobYachtProgram],
  ]) {
    for (const value of values) {
      assert.ok(text.includes(name(value, "tr")), value);
    }
  }
  assert.deepEqual([...lists.yachtPrograms], [...jobPosts.jobYachtPrograms]);
  assert.equal(anyJob().yachtProgram, null);
});

test("people are searched by what they tell in their profile", () => {
  const draw = (personal, language = "tr") =>
    drawing({ language }).draw(
      "app/[lang]/find-crew/CrewFilters.tsx",
      "CrewFilters",
      {
        filters: anyCrew,
        personal,
      },
    );
  const [start, experience, places, ...others] = optionsOf(
    draw(false),
    "select",
  );
  // Whoever is not available is not in the list at all.
  assert.deepEqual(start, [
    ["", "Fark etmez"],
    ["Available", "Müsait"],
    ["In 1 week", "1 hafta içinde müsait"],
    ["In 1 month", "1 ay içinde müsait"],
    ["Open to offers", "Tekliflere açık"],
  ]);
  assert.deepEqual(
    experience.map(([value]) => value),
    [
      "",
      "0_6_months",
      "1_year",
      "2_years",
      "3_years",
      "5_plus_years",
      "10_plus_years",
      "15_plus_years",
      "20_plus_years",
    ],
  );
  assert.deepEqual(
    places.map(([value]) => value),
    ["any", "yacht", "other"],
  );
  assert.deepEqual(others, []);
  assert.match(readable(draw(false)), /Kaptan ve yat hesapları cinsiyet/);
  assert.deepEqual(links(draw(false)), []);
  // After the login the search goes on where it was.
  const visitor = drawing({ language: "tr" }).draw(
    "app/[lang]/find-crew/CrewFilters.tsx",
    "CrewFilters",
    {
      filters: { ...anyCrew, query: "refit" },
      personal: false,
      signedOut: true,
    },
  );
  assert.deepEqual(links(visitor), [
    ["Giriş yap", "/login?next=%2Ffind-crew%3Fq%3Drefit"],
  ]);

  const personal = optionsOf(draw(true), "select").slice(3);
  assert.deepEqual(
    personal.map((options) => options.map(([value]) => value)),
    [
      ["", "Single", "Married"],
      ["", "Female", "Male"],
      ["", "No", "Yes"],
      ["", "No", "Yes"],
    ],
  );
  assert.match(readable(draw(true)), /yasalar izin veriyorsa/);
});

/** What the server does for an address: a page to go to, or the first list. */
async function deliver(kind, address, mocks) {
  const file = loadModule(`app/[lang]/${kind}/(list)/page.tsx`, {
    "next/headers": { headers: async () => new Headers() },
    "next/navigation": {
      redirect: (to) => {
        throw Object.assign(new Error("moved"), { to });
      },
      useSearchParams: () => new URLSearchParams(),
      useRouter: () => ({}),
    },
    "next/link": { __esModule: true, default: "a" },
    "app/lib/supabase.ts": { supabase: {} },
    ...mocks,
  });
  const params = {};
  for (const [key, value] of new URLSearchParams(address)) {
    params[key] = key in params ? [params[key], value].flat() : value;
  }
  try {
    const page = await file.default({ searchParams: Promise.resolve(params) });
    return page.props.first;
  } catch (error) {
    if (error.message !== "moved") throw error;
    return error.to;
  }
}

test("Find Jobs comes with the first posts, also under old addresses", async () => {
  const searched = [];
  const answers = { ok: true, jobs: [job], total: 40, nextCursor: "next" };
  const jobs = (address, { said = answers, allowed = true } = {}) =>
    deliver("jobs", address, {
      "app/lib/publicJobSearchServer.ts": {
        searchPublicJobs: async (filters, cursor) => {
          searched.push([filters.positions, cursor]);
          return said;
        },
      },
      "app/lib/requestRateLimitServer.ts": {
        consumeRequestRateLimit: () => ({ allowed }),
      },
    });
  assert.deepEqual(await jobs("position=Chef"), {
    search: "position=Chef",
    page: { entries: [job], total: 40, cursor: "next" },
  });
  assert.deepEqual(searched, [[["Chef"], null]]);
  // The page stays usable and the browser asks again.
  assert.equal(await jobs("", { said: { ok: false } }), null);
  assert.equal(await jobs("", { allowed: false }), null);
  assert.equal(searched.length, 2);

  assert.equal(await jobs("query=chef"), "/jobs?q=chef");
  assert.equal(await jobs("sort=best"), "/jobs");
  assert.equal(await jobs("q=a&q=b"), "/jobs");
});

test("Find Crew comes with the first people and never by personal details", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const searched = [];
  let fails = false;
  const people = (address) =>
    deliver("find-crew", address, {
      "app/lib/findCrewData.ts": {
        listDiscoverableCrewPage: async (cursor, filters) => {
          searched.push([
            cursor,
            crewSearch.crewSearchParams(filters).toString(),
          ]);
          if (fails) throw new Error("find_crew_profiles_unavailable");
          return { profiles: [profile], total: 1, nextCursor: null };
        },
      },
    });
  assert.deepEqual(await people("photo=1&gender=Female"), {
    search: "photo=1",
    page: { entries: [profile], total: 1, cursor: null },
  });
  assert.deepEqual(searched, [["", "photo=1"]]);
  assert.equal(await people("availability=Not+available"), "/find-crew");
  assert.equal(await people("position=Pirate"), "/find-crew");

  fails = true;
  assert.equal(await people(""), null);
  assert.equal(log.mock.callCount(), 1);
});
