import assert from "node:assert/strict";
import test from "node:test";
import {
  beginner,
  paper,
  profileOf,
  sailor,
  work,
} from "./helpers/crewProfiles.mjs";
import { settle } from "./helpers/device.mjs";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const address = "/api/crew/profile";
const long = "x".repeat(160);

/** The profile page as its owner sees it. */
function page(
  profile,
  { language = "en", account = signedIn("crew"), old, error } = {},
) {
  const desk = drawing({
    address: "/profile",
    language,
    account,
    old,
    answers: {
      ...(profile ? { [address]: { profile } } : {}),
      ...(error ? { [address]: error } : {}),
    },
    mocks: {
      "app/components/OwnPhoto.tsx": { OwnPhoto: () => null },
    },
  });
  const html = desk.draw("app/[lang]/profile/ProfilePage.tsx", "ProfilePage");
  return { html, text: readable(html), requested: desk.requested };
}

/** A part of the page while somebody uses it. */
function begin(file, name, props, { change = async () => {} } = {}) {
  const { react, show } = stage();
  const said = [];
  const sent = [];
  const part = loadModule(`app/[lang]/profile/${file}.tsx`, {
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/lib/supabase.ts": { supabase: {} },
    "app/lib/feedback.ts": {
      notify: {
        success: (text) => said.push(text),
        error: (text) => said.push(text),
      },
    },
    "app/lib/ownProfile.ts": {
      changeOwnProfile: async (request) => {
        sent.push(request);
        await change();
      },
    },
  })[name];
  return { shown: show(() => part(props)), show, said, sent };
}

test("everything somebody wrote stands on one page", () => {
  const { text, requested } = page(
    profileOf(sailor, { certificates: [paper({ hasFile: true })] }),
  );
  for (const part of [
    "Mert Işık",
    "Deckhand",
    "Your profile is 64% complete",
    "Basics",
    "+90 532 111 22 33",
    "Four seasons on deck.",
    "S/Y Rüzgâr",
    "Work elsewhere",
    "Otel Deniz",
    "Documents (1)",
    "On your CV · File added",
    "29 Feb 1996",
    "178 cm",
    "Turkish",
    "Native",
    "Tender driving",
    "The job I am looking for",
    "Bosun",
    "20–40 m",
  ]) {
    assert.ok(text.includes(part), part);
  }
  assert.deepEqual(requested, [address]);
});

test("the page speaks the language of the member", () => {
  const { text } = page(
    profileOf(sailor, { certificates: [paper({ onCv: false })] }),
    { language: "tr" },
  );
  for (const part of [
    "Gemici",
    "Profiliniz %64 dolu",
    "Temel bilgiler",
    "🇹🇷 Türkiye",
    "Belgeler (1)",
    "CV’nizde değil",
    "Türkçe",
    "Ana dil",
    "Güvenilir",
    "Aradığım iş",
    "Akdeniz",
    "Müsait",
  ]) {
    assert.ok(text.includes(part), part);
  }
  assert.doesNotMatch(text, /\b(Basics|Edit|Add|Deckhand|Native|Crew has)\b/);
});

test("whoever begins learns what belongs into every part", () => {
  const { text, html } = page(
    profileOf(beginner, {
      completion: {
        percent: 9,
        complete: false,
        missing: ["experience", "basics", "about", "personal"],
      },
    }),
  );
  for (const hint of [
    "Introduce yourself in a few sentences.",
    "Add the yachts you worked on, and other work as well.",
    "Add your passport, visas and certificates.",
    "Add the languages you speak.",
    "Choose what you are good at.",
    "Say which positions, yachts and regions would suit you.",
  ]) {
    assert.ok(text.includes(hint), hint);
  }
  assert.match(text, /Location Not added/);
  // Three steps at a time are enough.
  const names = buttons(html);
  assert.deepEqual(
    names.filter((name) => /^(Add your|Complete|Tell)/.test(name)),
    [
      "Add your experience",
      "Complete your basics",
      "Tell something about yourself",
    ],
  );
  for (const name of ["Basics: Edit", "About me: Add", "Documents: Add"]) {
    assert.ok(names.includes(name), name);
  }
});

test("what is kept on the device can be read but not changed", () => {
  const profile = profileOf(sailor, { certificates: [paper()] });
  const { html, text } = page(profile, { old: true });
  assert.match(text, /S\/Y Rüzgâr/);
  assert.deepEqual(buttons(html), ["Copy your Crew ID 3A77719F"]);
  assert.match(html, /<select[^>]*disabled/);
});

test("the way to the CV and to the own entry in Find Crew", () => {
  const addressesOf = (profile, options) =>
    links(page(profile, options).html).map(([, href]) => href);
  assert.deepEqual(addressesOf(profileOf(sailor)), [
    "/crew/3A77719F",
    "/find-crew/3A77719F",
    "/my-blue",
    "/portal/team",
  ]);
  const away = profileOf(sailor, { availability: "Not available" });
  assert.ok(!addressesOf(away).includes("/find-crew/3A77719F"));
  assert.match(page(away).text, /You are not shown in Find Crew\./);

  // BlueDeck has taken it out: its owner reads that, and nothing that is wrong.
  const hidden = { account: signedIn("crew", { profileHidden: true }) };
  assert.ok(
    !addressesOf(profileOf(sailor), hidden).includes("/find-crew/3A77719F"),
  );
  const { text } = page(profileOf(sailor), hidden);
  assert.doesNotMatch(text, /You are (not )?shown in Find Crew/);
  assert.match(text, /support/i);
});

test("owners and yacht accounts have no profile", () => {
  const { MemberApiError } = drawing();
  const { html, text } = page(null, {
    account: signedIn("owner"),
    error: new MemberApiError("Only crew.", 403, "crew_only"),
  });
  assert.match(text, /Profiles are for crew and captains/);
  assert.deepEqual(links(html), [["Dashboard", "/dashboard"]]);
  assert.doesNotMatch(text, /Try again/);
});

test("a profile that cannot be loaded can be asked for again", () => {
  const { MemberApiError } = drawing();
  const lost = page(null, { error: new MemberApiError("Lost.", 0, "offline") });
  assert.deepEqual(buttons(lost.html), ["Try again"]);
  const account = { status: "unavailable" };
  const without = page(profileOf(sailor), { account });
  assert.deepEqual(buttons(without.html), ["Try again"]);
  // While it is loading nothing else is claimed.
  const loading = page(null);
  assert.deepEqual(buttons(loading.html), []);
  assert.match(loading.html, /aria-busy="true"/);
});

const rowsOf = (shown) =>
  partsOf(shown.now)
    .filter(({ type }) => type.name === "Row")
    .map(({ props }) => props);

/** The steps of the first card and what a tap on each opens. */
function steps(profile, missing) {
  const opened = [];
  const { shown } = begin("ProfileSide", "CompletionCard", {
    profile: {
      ...profile,
      completion: { percent: 40, complete: false, missing },
    },
    onOpen: (window) => opened.push(window),
    onPhoto: () => opened.push("photo"),
  });
  return rowsOf(shown).map(({ title, onClick }) => {
    onClick();
    return [title, opened.at(-1)];
  });
}

test("a step leads right to where something is missing", () => {
  const brief = work({ name: "M/Y Aurora", duties: "" });
  const full = work({ duties: long });
  const profile = profileOf(beginner);
  assert.deepEqual(steps(profile, ["photo", "experience", "about"]), [
    ["Add your photo", "photo"],
    ["Add your experience", { part: "experience", experience: null }],
    ["Tell something about yourself", { part: "about" }],
  ]);
  assert.deepEqual(
    steps({ ...profile, experiences: [full, brief] }, ["experience"]),
    [["Tell more about M/Y Aurora", { part: "experience", experience: brief }]],
  );
  // One that is told well needs a second one beside it.
  assert.deepEqual(steps({ ...profile, experiences: [full] }, ["experience"]), [
    ["Add another experience", { part: "experience", experience: null }],
  ]);
  assert.deepEqual(steps({ ...profile, about: "Hello." }, ["about"]), [
    ["Tell a little more about yourself", { part: "about" }],
  ]);
});

test("a complete profile is praised and asks for nothing", () => {
  const { html, text } = page(
    profileOf(sailor, {
      completion: { percent: 92, complete: true, missing: ["skills"] },
    }),
  );
  assert.match(text, /Your profile is complete/);
  assert.doesNotMatch(text, /92%/);
  assert.ok(!buttons(html).includes("Choose your skills and strengths"));
});

test("a tap on an entry changes that entry, the button adds one", () => {
  const opened = [];
  const certificate = paper();
  const [experience] = sailor.experiences;
  const { shown, show } = begin("ProfileCards", "ProfileCards", {
    profile: profileOf(sailor, { certificates: [certificate] }),
    onOpen: (window) => opened.push(window),
  });
  const named = (drawn, name) =>
    partsOf(drawn.now).find(({ type }) => type.name === name);
  for (const [name, part, entry] of [
    ["Experiences", "experience", experience],
    ["Certificates", "certificate", certificate],
  ]) {
    const { type, props } = named(shown, name);
    const card = show(() => type(props));
    rowsOf(card)[0].onClick();
    named(card, "Part").props.onChange();
    assert.deepEqual(opened.splice(0), [
      { part, [part]: entry },
      { part, [part]: null },
    ]);
  }
});

test("the availability is saved as soon as it is chosen", async () => {
  let answer;
  const { shown, said, sent } = begin(
    "ProfileSide",
    "AvailabilityCard",
    { availability: "Available", hidden: false, readOnly: false },
    { change: () => new Promise((done, fail) => (answer = { done, fail })) },
  );
  const select = () => {
    const field = partsOf(shown.now).find(({ type }) => type.name === "Field");
    return field.props.children({}).props;
  };
  select().onChange({ target: { value: "In 1 week" } });
  // What was chosen stands there at once, and nothing else can be chosen.
  assert.deepEqual([select().value, select().disabled], ["In 1 week", true]);
  await settle();
  assert.deepEqual(sent, [
    { method: "PATCH", body: { availability: "In 1 week" } },
  ]);
  answer.fail(new Error("lost"));
  await settle();
  assert.deepEqual([select().value, select().disabled], ["Available", false]);
  assert.match(said[0], /could not be reached/);

  select().onChange({ target: { value: "Not available" } });
  await settle();
  answer.done();
  await settle();
  assert.equal(said[1], "Your availability was saved.");
});
