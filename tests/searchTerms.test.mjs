import assert from "node:assert/strict";
import test from "node:test";
import { fakeDatabase, loadModule } from "./helpers/loadModule.mjs";

const jobs = loadModule("app/[lang]/jobs/jobSearchTerms.ts");
const crew = loadModule("app/[lang]/find-crew/crewSearchTerms.ts");
const { publicJobSearchParams } = loadModule("app/lib/publicJobSearch.ts");
const { crewSearchParams } = loadModule("app/lib/crewSearch.ts");

/** The search on Find Jobs for what stands in the address of the page. */
const jobSearch = (address) => jobs.readJobSearch(new URLSearchParams(address));
const crewSearch = (address) =>
  crew.readCrewSearch(new URLSearchParams(address));
const labels = (parts) => parts.map((part) => part.label);

const everythingAboutJobs = [
  "position=Captain",
  "position=Chef",
  "department=Deck",
  "location=Göcek",
  "employmentType=seasonal",
  "candidateType=team",
  "candidateType=couple",
  "yachtType=motor_yacht",
  "yachtProgram=charter",
  "yachtFlag=MT",
  "lengthMin=40",
  "lengthMax=60",
  "crewMin=5",
  "salaryMin=3000",
  "salaryCurrency=EUR",
  "salaryPeriod=month",
].join("&");
const everythingAboutCrew = [
  "position=Chef",
  "position=Captain",
  "availability=In 1 week",
  "nationality=Turkey",
  "experienceType=yacht",
  "experienceMin=3_years",
  "premium=1",
  "photo=1",
  "gallery=1",
  "teamCouple=1",
  "maritalStatus=Single",
  "gender=Female",
  "smoker=No",
  "visibleTattoos=No",
].join("&");

test("a job search is told in words, in both languages", () => {
  const filters = jobSearch(everythingAboutJobs);
  assert.deepEqual(labels(jobs.jobSearchParts(filters, "tr")), [
    "Kaptan",
    "Şef",
    "Güverte",
    "Göcek",
    "Sezonluk",
    "Çift veya ekip",
    "Motor yat",
    "Charter",
    "🇲🇹 Malta",
    "40–60 m",
    "En az 5 mürettebat",
    "En az €3.000 / ay",
  ]);
  assert.deepEqual(labels(jobs.jobSearchParts(filters, "en")), [
    "Captain",
    "Chef",
    "Deck",
    "Göcek",
    "Seasonal",
    "Couple or team",
    "Motor yacht",
    "Charter",
    "🇲🇹 Malta",
    "40–60 m",
    "At least 5 crew",
    "From €3,000 / month",
  ]);
  const one = (address) =>
    labels(jobs.jobSearchParts(jobSearch(address), "tr"));
  assert.deepEqual(one("candidateType=individual"), ["Tek kişi"]);
  assert.deepEqual(one("lengthMax=30"), ["En fazla 30 m"]);
  assert.deepEqual(one("salaryCurrency=USD&salaryPeriod=day"), ["USD / gün"]);
  assert.deepEqual(one("q=chef&sort=start_soonest"), []);
});

test("a crew search is told in words, in both languages", () => {
  const filters = crewSearch(everythingAboutCrew);
  assert.deepEqual(labels(crew.crewSearchParts(filters, "tr")), [
    "Kaptan",
    "Şef",
    "1 hafta içinde müsait",
    "🇹🇷 Türkiye",
    "Yatta 3+ yıl",
    "Eksiksiz profil",
    "Fotoğraflı",
    "Galerisi olan",
    "Çift veya ekip",
    "Bekâr",
    "Kadın",
    "Sigara içmiyor",
    "Görünür dövmesi yok",
  ]);
  assert.deepEqual(labels(crew.crewSearchParts(filters, "en")), [
    "Captain",
    "Chef",
    "Available in 1 week",
    "🇹🇷 Turkey",
    "3+ years on yachts",
    "Complete profile",
    "With a photo",
    "With more photos",
    "Couple or team",
    "Single",
    "Female",
    "Non-smoker",
    "No visible tattoos",
  ]);
  const one = (address) =>
    labels(crew.crewSearchParts(crewSearch(address), "tr"));
  assert.deepEqual(one("experienceType=other"), ["Yat dışında çalışmış"]);
  assert.deepEqual(one("experienceMin=1_year"), ["1+ yıl deneyim"]);
  assert.deepEqual(one("q=chef"), []);
});

test("each part can be taken away on its own", () => {
  for (const [filters, partsOf, params] of [
    [
      jobSearch(everythingAboutJobs),
      jobs.jobSearchParts,
      publicJobSearchParams,
    ],
    [crewSearch(everythingAboutCrew), crew.crewSearchParts, crewSearchParams],
  ]) {
    const parts = partsOf(filters, "en");
    const search = params(filters).toString();
    for (const part of parts) {
      const rest = part.without(filters);
      assert.deepEqual(
        labels(partsOf(rest, "en")),
        labels(parts).filter((label) => label !== part.label),
        part.label,
      );
      assert.notEqual(params(rest).toString(), search, part.label);
    }
    // However fast one after the other: each takes away only its own.
    const nothing = parts.reduce((left, part) => part.without(left), filters);
    assert.equal(params(nothing).toString(), "");
  }
});

test("two filters with the same name are still two filters", () => {
  const parts = jobs.jobSearchParts(
    jobSearch("position=Purser&department=Purser&position=Chef"),
    "tr",
  );
  assert.deepEqual(labels(parts), ["Şef", "Purser", "Purser"]);
  assert.equal(new Set(parts.map((part) => part.id)).size, 3);
});

test("a country has the name it has in the language of the page", () => {
  const flags = (language) =>
    labels(
      jobs.jobSearchParts(
        jobSearch("yachtFlag=FR&yachtFlag=GB&yachtFlag=CZ"),
        language,
      ),
    );
  assert.deepEqual(flags("tr"), [
    "🇨🇿 Çekya",
    "🇫🇷 Fransa",
    "🇬🇧 Birleşik Krallık",
  ]);
  assert.deepEqual(flags("en"), [
    "🇨🇿 Czechia",
    "🇫🇷 France",
    "🇬🇧 United Kingdom",
  ]);
  const { nationalityLabel } = loadModule("app/components/crewProfileTexts.ts");
  assert.equal(nationalityLabel("China", "tr"), "🇨🇳 Çin");
  assert.equal(nationalityLabel("Indian", "tr"), "🇮🇳 Hindistan");
});

test("without a salary the list is not in the order of salaries any more", () => {
  const without = (sort) => {
    const filters = jobSearch(
      `salaryCurrency=EUR&salaryPeriod=month&sort=${sort}`,
    );
    const [salary] = jobs.jobSearchParts(filters, "en");
    assert.equal(salary.label, "EUR / month");
    return jobs.jobSearchPath(salary.without(filters));
  };
  assert.equal(without("salary_highest"), "/jobs");
  assert.equal(without("start_soonest"), "/jobs?sort=start_soonest");
});

test("the address of a page says what is looked for, or nothing at all", () => {
  assert.equal(
    jobs.jobSearchPath(jobSearch("position=Chef&q=refit")),
    "/jobs?q=refit&position=Chef",
  );
  assert.equal(
    crew.crewSearchPath(crewSearch("photo=1")),
    "/find-crew?photo=1",
  );
  assert.equal(jobs.jobSearchPath(jobSearch("")), "/jobs");
  assert.equal(crew.crewSearchPath(crewSearch("")), "/find-crew");
  for (const wrong of ["sort=best", "position=Pirate", "salaryMin=-1", "a=b"]) {
    assert.equal(jobSearch(wrong), null, wrong);
  }
  for (const wrong of ["availability=Not available", "photo=yes", "a=b"]) {
    assert.equal(crewSearch(wrong), null, wrong);
  }
});

test("a kept search with another spelling of a job still works", () => {
  const address = "position=Chief+Stewardess&position=Boatswain";
  for (const search of [jobSearch(address), crewSearch(address)]) {
    assert.deepEqual(search.positions, ["Bosun", "Chief Steward/ess"]);
  }
});

test("every country in the list can be searched for", () => {
  const { nationalityOptions, nationalityStorageValue } = loadModule(
    "app/lib/countries.ts",
  );
  for (const country of nationalityOptions) {
    const nationality = nationalityStorageValue(country);
    const search = crewSearch(`${new URLSearchParams({ nationality })}`);
    assert.equal(search?.nationality, country.countryEn);
  }
});

test("a kept search has a name", () => {
  assert.equal(
    jobs.jobSearchLabel("q=refit&position=Chef", "tr"),
    "“refit” · Şef",
  );
  assert.equal(jobs.jobSearchLabel("", "tr"), "Bütün ilanlar");
  assert.equal(jobs.jobSearchLabel("", "en"), "Every job post");
  // Kept before a filter was given up: better than an empty line.
  assert.equal(jobs.jobSearchLabel("brand=Benetti", "tr"), "brand=Benetti");
});

test("only an answer that is a list is taken for one", () => {
  assert.deepEqual(jobs.readJobPage({ jobs: [], total: 0, nextCursor: null }), {
    entries: [],
    total: 0,
    cursor: null,
  });
  assert.deepEqual(
    crew.readCrewPage({ profiles: ["Elif"], total: 9, nextCursor: "n" }),
    {
      entries: ["Elif"],
      total: 9,
      cursor: "n",
    },
  );
  for (const read of [jobs.readJobPage, crew.readCrewPage]) {
    for (const wrong of [
      null,
      "",
      {},
      { ok: false },
      { jobs: {}, profiles: 1 },
    ]) {
      assert.equal(read(wrong), null);
    }
  }
});

const post = {
  listingNumber: "25084",
  title: "Second Engineer",
  position: "Second Engineer",
  department: "Engineering",
  location: "Göcek, Türkiye",
  summary: "",
  description: "Join us for the summer.",
  responsibilities: [],
  requirements: [],
  benefits: [],
  employmentType: "seasonal",
  candidateType: "any",
  salary: null,
  smokerPolicy: "no_preference",
  visibleTattooPolicy: "no_preference",
  requiredLanguages: ["French", "Italian"],
  requiredSkills: ["Tender driving"],
  requiredCharacteristics: [],
  requiredCertificates: [],
  requiredVisas: ["Schengen Visa"],
  yachtType: "motor_yacht",
  yachtProgram: "charter",
};

test("job posts are found by Turkish and by English words", () => {
  const { matchesPublicJobSearch } = loadModule("app/lib/publicJobSearch.ts");
  const found = (words) =>
    matchesPublicJobSearch(post, jobSearch(new URLSearchParams({ q: words })));
  for (const words of [
    "ikinci mühendis",
    "IKINCI MUHENDIS",
    "İkinci Mühendis",
    "second engineer",
    "makine",
    "engineering",
    "gocek",
    "GÖCEK turkiye",
    "sezonluk motor yat",
    "seasonal motor yacht",
    "fransızca",
    "french",
    "italyanca",
    "schengen vizesi",
    "25084",
  ]) {
    assert.equal(found(words), true, words);
  }
  for (const words of ["kaptan", "ikinci kaptan", "interior", "antalya"]) {
    assert.equal(found(words), false, words);
  }
  const toys = { ...post, department: "Toys" };
  for (const words of ["watersports", "su sporları", "toys"]) {
    assert.ok(
      matchesPublicJobSearch(
        toys,
        jobSearch(new URLSearchParams({ q: words })),
      ),
      words,
    );
  }
  const near = (location) =>
    matchesPublicJobSearch(post, { ...jobSearch(""), location });
  assert.equal(near("göcek"), true);
  assert.equal(near("GOCEK, TURKIYE"), true);
  assert.equal(near("Bodrum"), false);
});

test("crew are found by Turkish and by English words", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  const row = {
    id: "10000000-0000-4000-8000-000000000002",
    user_id: "10000000-0000-4000-8000-000000000001",
    public_crew_id: "BDTEST01",
    status: "active",
    full_name: "Işıl Çağlar",
    current_position: "Stewardess",
    current_positions: ["Stewardess"],
    seeking_positions: ["Chief Stewardess"],
    location: "Göcek, Türkiye",
    nationality: "Germany",
    languages: [
      { name: "French", level: "Fluent" },
      { name: "Croatian", level: "Basic" },
    ],
    personal_skills: [],
    personal_characteristics: [],
    work_preferences: [],
    notes: "",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    _cursor_updated_at: "2026-01-01T00:00:00Z",
    _cursor_id: "10000000-0000-4000-8000-000000000002",
  };
  const { listDiscoverableCrewPage } = loadModule("app/lib/findCrewData.ts", {
    "@supabase/supabase-js": {
      createClient: () =>
        fakeDatabase(
          { crew_profiles: [row] },
          {
            onRpc: (name) =>
              name === "bluedeck_public_crew_page"
                ? { data: { rows: [row], has_more: false }, error: null }
                : { data: [], error: null },
          },
        ),
    },
  });
  const found = async (words) =>
    (
      await listDiscoverableCrewPage(
        "",
        crewSearch(new URLSearchParams({ q: words })),
      )
    ).total === 1;
  for (const words of [
    "hostes",
    "baş hostes",
    "stewardess",
    "iç hizmetler",
    "interior",
    "almanya",
    "germany",
    "german",
    "göcek",
    "GOCEK",
    "fransızca",
    "french",
    "hırvatça",
    "müsait",
  ]) {
    assert.equal(await found(words), true, words);
  }
  // The full name stays hidden, so it cannot be searched for either.
  for (const words of ["Işıl", "caglar", "kaptan", "deck"]) {
    assert.equal(await found(words), false, words);
  }
});
