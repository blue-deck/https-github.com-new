import assert from "node:assert/strict";
import test from "node:test";
import { beginner, cvOf, sailor, work } from "./helpers/crewProfiles.mjs";
import { drawing, links, readable } from "./helpers/drawing.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { fileBehind } from "./helpers/photos.mjs";

process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

const profileId = "40000000-0000-4000-8000-000000000001";
const userId = "10000000-0000-4000-8000-000000000003";
const otherId = "50000000-0000-4000-8000-000000000001";
const { loadCrewCv } = loadModule("app/lib/crewProfileServer.ts");

const own = { crew_profile_id: profileId };
const rowOf = (id, more) => ({ ...own, id, yacht_name: id, ...more });

/** A crew member with something of everything, next to somebody else's. */
function records() {
  const hidden = { show_on_cv: false };
  const shown = { show_on_cv: true };
  const chosen = { show_on_profile: true };
  const theirs = { crew_profile_id: otherId };
  return {
    crew_experiences: [
      rowOf("Aurora 1", {
        position: "Deckhand",
        start_date: "2021-04-01",
        end_date: "2022-10-31",
        photo_url: `${profileId}/aurora.webp`,
      }),
      rowOf("Aurora 2", { start_date: "2023-04-01", end_date: null }),
      rowOf("Otel Deniz", {
        start_date: "2018-01-01",
        end_date: "2019-12-31",
        yacht_type: "__BLUDECK_OTHER_WORK__",
        references_on_request: true,
      }),
      rowOf("THEIR YACHT", theirs),
    ],
    crew_references: [
      { ...own, ...shown, crew_experience_id: "Aurora 1", name: "Kaan Demir" },
      { ...own, ...shown, crew_experience_id: "Aurora 2", name: "Jo Miller" },
      { ...own, ...hidden, crew_experience_id: "Aurora 2", name: "HIDDEN" },
      {
        ...own,
        ...shown,
        crew_experience_id: "Otel Deniz",
        name: "ON REQUEST",
      },
      { ...theirs, ...shown, crew_experience_id: "Aurora 1", name: "THEIR" },
    ],
    crew_documents: [
      { ...own, ...shown, id: "1", document_type: "ENG1 Medical" },
      { ...own, ...hidden, id: "2", document_type: "HIDDEN PAPER" },
      { ...theirs, ...shown, id: "3", document_type: "THEIR PAPER" },
    ],
    crew_portfolio_photos: [
      { ...own, ...chosen, image_url: `${profileId}/deck.jpg` },
      { ...own, ...chosen, image_url: `${userId}/tender.jpg` },
      { ...own, show_on_profile: false, image_url: `${profileId}/HIDDEN.jpg` },
      { ...own, ...chosen, image_url: `${otherId}/THEIR-FILE.jpg` },
      { ...theirs, ...chosen, image_url: `${otherId}/THEIR-PHOTO.jpg` },
    ],
  };
}

const profile = {
  id: profileId,
  user_id: userId,
  public_crew_id: "3A77719F",
  full_name: "Mert Işık",
  profile_photo_url: `${userId}/portrait.jpg`,
  date_of_birth: "1996-02-29",
  status: "PRIVATE STATUS",
  passport_no: "PRIVATE PASSPORT",
  notes: "PRIVATE NOTE",
};

const load = (tables = records(), { fail } = {}) =>
  loadCrewCv(
    fakeDatabase({ crew_profiles: [profile], ...tables }, { fail }),
    profileId,
  );

test("a CV holds what its owner chose for it and nothing else", async () => {
  const tables = records();
  // Whoever has worked on many yachts finds them all.
  const seasons = Array.from({ length: 65 }, (_, index) =>
    rowOf(`Yacht ${index}`, {
      start_date: "2010-01-01",
      end_date: "2010-02-01",
    }),
  );
  tables.crew_experiences.push(...seasons);
  const cv = await load(tables);
  assert.equal(cv.experiences.length, 68);
  assert.deepEqual(
    cv.certificates.map(({ name }) => name),
    ["ENG1 Medical"],
  );
  assert.equal(cv.dateOfBirth, "1996-02-29");
  assert.doesNotMatch(JSON.stringify(cv), /HIDDEN|THEIR|PRIVATE|__BLUDECK/);
});

test("people stand at the work they can tell about", async () => {
  const { experiences } = await load();
  assert.deepEqual(
    experiences.map(({ name, elsewhere, references }) => [
      name,
      elsewhere,
      references.map((person) => person.name),
    ]),
    [
      // What somebody does now comes first.
      ["Aurora 2", false, ["Jo Miller"]],
      ["Aurora 1", false, ["Kaan Demir"]],
      ["Otel Deniz", true, []],
    ],
  );
});

test("a CV shows the chosen photos, all from the owner's own folders", async () => {
  const { photo, photos, experiences } = await load();
  const all = [photo, ...experiences.map((entry) => entry.photo), ...photos];
  const links = all.filter(Boolean);
  assert.deepEqual(links.map(fileBehind), [
    `crew-portfolio/${userId}/portrait.jpg`,
    `crew-portfolio/${profileId}/aurora.webp`,
    `crew-portfolio/${profileId}/deck.jpg`,
    `crew-portfolio/${userId}/tender.jpg`,
  ]);
});

test("a CV that could only be read in part is not handed out", async () => {
  for (const table of ["crew_profiles", ...Object.keys(records())]) {
    await assert.rejects(
      load(records(), { fail: { [table]: "XX000" } }),
      { code: "XX000" },
      table,
    );
  }
});

const { cvContent } = loadModule("app/[lang]/profile/cv/cvContent.ts");

test("a CV tells everything somebody has written, in both languages", () => {
  const cv = cvOf(sailor, {
    certificates: [
      { name: "ENG1 Medical", validUntil: "2027-02-10", neverExpires: false },
      { name: "Padi Open Water", validUntil: "", neverExpires: true },
      { name: "Yacht Etiquette", validUntil: "", neverExpires: false },
    ],
  });
  const english = cvContent(cv, "en");
  assert.equal(english.position, "Deckhand");
  assert.deepEqual(
    english.contacts.map(({ text }) => text),
    ["+90 532 111 22 33", "mert@example.invalid", "Bodrum"],
  );
  assert.deepEqual(
    english.details.items.map(({ label, value }) => `${label}: ${value}`),
    [
      "Date of birth: 29 Feb 1996",
      "Nationality: Turkey",
      "Gender: Male",
      "Marital status: Single",
      "Height: 178 cm",
      "Weight: 74 kg",
      "Smoker: No",
      "Visible tattoos: Yes",
    ],
  );
  assert.deepEqual(
    english.documents.items.map(({ validity }) => validity),
    ["Valid until 10 Feb 2027", "Does not expire", ""],
  );

  const turkish = cvContent(cv, "tr");
  assert.equal(turkish.position, "Gemici");
  assert.deepEqual(
    turkish.work.map(({ title, places: [place] }) => [
      title,
      place.name,
      place.time,
      place.details,
    ]),
    [
      [
        "Yat deneyimi",
        "S/Y Rüzgâr",
        "Nis 2022 – Eki 2025",
        "Yelkenli yat · Charter · 32 m · Göcek",
      ],
      ["Diğer deneyim", "Otel Deniz", "Oca 2018 – Ara 2019", "Fethiye"],
    ],
  );
  const [onYacht, elsewhere] = turkish.work.map(({ places: [place] }) => place);
  assert.deepEqual(
    onYacht.references.map(({ name, role }) => [name, role]),
    [["Kaan Demir", "Kaptan"]],
  );
  assert.equal(elsewhere.onRequest, "Referans istendiğinde verilir.");
  assert.deepEqual(turkish.languages.items, [
    { label: "Türkçe", value: "Ana dil" },
    { label: "İngilizce", value: "Akıcı" },
  ]);
  assert.deepEqual(
    turkish.choices.map(({ items }) => items),
    [["Tender kullanımı", "İdari işler"], ["Güvenilir"]],
  );
});

test("a contact is a link only when it cannot be anything else", () => {
  const linkOf = (change) =>
    cvContent(cvOf({ ...beginner, email: "", ...change }), "en").contacts[0]
      .href;
  assert.equal(linkOf({ phone: "+90 (532) 111-22-33" }), "tel:+905321112233");
  assert.equal(linkOf({ email: "ada@example.com" }), "mailto:ada@example.com");
  assert.equal(linkOf({ location: "https://example.com" }), undefined);
  for (const phone of [
    "javascript:alert(1)",
    "call me",
    "12345?body=hello",
    "+90 532 111 22 33;ext=1",
  ]) {
    assert.equal(linkOf({ phone }), undefined, phone);
  }
  for (const email of [
    "javascript:alert(1)",
    "ada@example.com?bcc=other@example.com",
    "ada@example.com&body=hello",
    "ada@example.com\r\nBcc:other@example.com",
  ]) {
    assert.equal(linkOf({ email }), undefined, email);
  }
});

const sheet = (cv, language = "en") =>
  drawing({ language }).draw("app/[lang]/profile/cv/CvSheet.tsx", "CvSheet", {
    content: cvContent(cv, language),
    language,
  });

test("the page shows the whole CV", () => {
  const html = sheet(
    cvOf(
      { ...sailor, experiences: [work({ photo: "/api/photos/aurora" })] },
      { certificates: [{ name: "Passport", validUntil: "2031-05-01" }] },
    ),
  );
  assert.match(html, /<article[^>]* lang="en"/);
  assert.match(html, /src="\/api\/photos\/portrait\?size=medium"/);
  assert.match(html, /src="\/api\/photos\/aurora\?size=medium"/);
  const text = readable(html);
  for (const part of [
    /Mert Işık Deckhand \+90 532 111 22 33 mert@example\.invalid Bodrum/,
    /About me Four seasons on deck\. I like a tidy yacht\./,
    /Yacht experience 3\+ years S\/Y Rüzgâr Deckhand Apr 2022 – Oct 2025/,
    /Documents Passport Valid until 1 May 2031/,
    /Personal details Date of birth 29 Feb 1996/,
    /Languages Turkish Native English Fluent/,
    /Skills Tender driving Administration/,
  ]) {
    assert.match(text, part);
  }
  assert.deepEqual(links(html), [
    ["+90 532 111 22 33", "tel:+905321112233"],
    ["mert@example.invalid", "mailto:mert@example.invalid"],
  ]);
});

test("a CV claims nothing its owner did not write", () => {
  for (const language of ["en", "tr"]) {
    const text = readable(sheet(cvOf(beginner), language));
    assert.equal(
      text,
      language === "en"
        ? "Mert Işık Yacht crew mert@example.invalid"
        : "Mert Işık Yat mürettebatı mert@example.invalid",
    );
  }
});

test("the address of a CV is the same for everybody and tells nothing", async () => {
  const { generateMetadata } = loadModule("app/[lang]/profile/cv/page.tsx", {
    "app/[lang]/profile/cv/CvPage.tsx": { CvPage: "cv" },
  });
  const params = Promise.resolve({ lang: "en" });
  const { title, robots } = await generateMetadata({ params });
  assert.equal(title, "My CV | BlueDeck");
  assert.deepEqual(robots, { index: false, follow: false });
});

test("only its owner is handed a CV", async () => {
  const mert = { userId };
  const ask = async (request, role = "crew") => {
    const database = fakeDatabase(
      { crew_profiles: [profile], ...records() },
      { account: { role, profileId, crewId: "3A77719F", name: "Mert Işık" } },
    );
    const { GET } = loadModule(
      "app/api/crew/profile/cv/route.ts",
      signedInMocks(database),
    );
    const response = await GET(memberRequest("GET", request));
    assert.match(response.headers.get("cache-control"), /private.*no-store/);
    return { status: response.status, ...(await response.json()) };
  };
  const { status, cv } = await ask(mert);
  assert.deepEqual([status, cv.name], [200, "Mert Işık"]);
  assert.equal((await ask()).status, 401);
  const owner = await ask(mert, "owner");
  assert.deepEqual([owner.status, owner.code], [403, "crew_only"]);
});
