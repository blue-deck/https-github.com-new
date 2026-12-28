import assert from "node:assert/strict";
import test from "node:test";
import {
  beginner,
  kaan,
  paper,
  profileOf,
  sailor,
  work,
} from "./helpers/crewProfiles.mjs";
import { buttons, drawing, readable } from "./helpers/drawing.mjs";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const folder = "app/[lang]/profile/";

/**
 * A window of the profile page: what it hands to its form, and in `requests`
 * what reaches the server when the form is saved.
 */
function open(name, props) {
  const { react, show } = stage();
  const requests = [];
  const memberApi = loadModule("app/lib/memberApi.ts", {
    "app/lib/supabase.ts": { supabase: {} },
  });
  const component = loadModule(`${folder}${name}.tsx`, {
    react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/lib/supabase.ts": { supabase: {} },
    "app/lib/memberApi.ts": memberApi,
    "app/lib/ownProfile.ts": {
      changeOwnProfile: async (request, part = "") =>
        requests.push({ ...request, part }),
    },
    "app/lib/documentUpload.ts": {
      useDocumentFile: () => async (file, save) =>
        save(file ? `stored/${file.name}` : null),
    },
  })[name];
  const shown = show(() => component({ onClose() {}, ...props }));
  const { start, check, send, explain, removal, title } = shown.now.props;
  return {
    ...{ start, requests, explain, removal, title, memberApi },
    /** What has to be corrected after these changes. */
    wrong: (change) => check?.({ ...start, ...change }) || {},
    /** Saves these changes and gives back what was sent. */
    async save(change) {
      await send({ ...start, ...change }, change);
      return requests.at(-1);
    },
  };
}
const profile = profileOf(sailor);

test("a form that was only opened has nothing to correct", () => {
  for (const [name, props] of [
    ["BasicsDialog", { profile }],
    ["PersonalDialog", { profile }],
    ["AboutDialog", { profile }],
    ["SkillsDialog", { profile }],
    ["WishesDialog", { profile }],
    ["LanguagesDialog", { profile }],
    ["ExperienceDialog", { experience: sailor.experiences[0] }],
    ["ExperienceDialog", { experience: sailor.experiences[1] }],
    ["CertificateDialog", { profileId: profile.id, certificate: paper() }],
  ]) {
    assert.deepEqual(open(name, props).wrong({}), {}, name);
  }
});

test("the basics are sent field by field", async () => {
  const basics = open("BasicsDialog", { profile });
  assert.equal(basics.start.nationality, "TR");
  assert.deepEqual(await basics.save({ phone: "+44 7700 900123" }), {
    method: "PATCH",
    body: { phone: "+44 7700 900123" },
    part: "",
  });
  assert.deepEqual(basics.wrong({ name: " ", phone: "0532 111 22 33" }), {
    name: "Enter your full name.",
    phone: "Check the number and its country code.",
  });
  // Whoever has only begun has to say what they do.
  const first = open("BasicsDialog", { profile: profileOf(beginner) });
  assert.deepEqual(Object.keys(first.wrong({})), ["position"]);
});

test("a number that was taken out again is nothing, not zero", async () => {
  const personal = open("PersonalDialog", { profile });
  assert.deepEqual(
    [personal.start.heightCm, personal.start.weightKg],
    ["178", "74"],
  );
  const { body } = await personal.save({ heightCm: "", weightKg: "75" });
  assert.deepEqual(body, { heightCm: null, weightKg: 75 });
  assert.deepEqual((await personal.save({ smoker: "Yes" })).body, {
    smoker: "Yes",
  });
  assert.deepEqual(Object.keys(personal.wrong({ heightCm: "1.78" })), [
    "heightCm",
  ]);
  assert.deepEqual(Object.keys(personal.wrong({ weightKg: "x" })), [
    "weightKg",
  ]);
});

test("a language needs to say how well somebody speaks it", async () => {
  const dialog = open("LanguagesDialog", { profile });
  const added = [...sailor.languages, { name: "Greek", level: "" }];
  assert.deepEqual(dialog.wrong({ languages: added }), {
    Greek: "How well do you speak it?",
  });
  const languages = sailor.languages.slice(1);
  assert.deepEqual((await dialog.save({ languages })).body, { languages });
});

const experienceOf = async (dialog, change) => {
  const { body, ...request } = await dialog.save(change);
  return {
    request,
    body,
    entry: JSON.parse(body.get("experience")),
  };
};

test("a month somebody chose becomes a whole one", async () => {
  const dialog = open("ExperienceDialog", { experience: null });
  const { entry, request } = await experienceOf(dialog, {
    name: "M/Y Aurora",
    position: "Deckhand",
    startMonth: "2024-02",
    endMonth: "2024-02",
    size: "45,5",
  });
  assert.equal(request.method, "PUT");
  assert.match(request.part, /^\/experiences\/[0-9a-f-]{36}$/);
  assert.deepEqual(
    [entry.startDate, entry.endDate],
    ["2024-02-01", "2024-02-29"],
  );
  assert.equal(entry.yachtSize, "45.5 m");

  // A second attempt speaks of the same experience.
  const again = await dialog.save({ name: "M/Y Aurora" });
  assert.equal(again.part, request.part);
});

test("the day somebody once gave stays while its month does", async () => {
  const experience = work({ startDate: "2022-04-17", endDate: "2025-10-09" });
  const dialog = open("ExperienceDialog", { experience });
  assert.equal(dialog.title, "S/Y Rüzgâr");
  const { entry } = await experienceOf(dialog, {});
  assert.deepEqual(
    [entry.startDate, entry.endDate],
    ["2022-04-17", "2025-10-09"],
  );
  const changed = await experienceOf(dialog, { endMonth: "2025-11" });
  assert.equal(changed.entry.endDate, "2025-11-30");
  const current = await experienceOf(dialog, { current: true });
  assert.equal(current.entry.endDate, "");
});

test("an experience says what is missing in it", () => {
  const dialog = open("ExperienceDialog", { experience: null });
  assert.deepEqual(dialog.wrong({}), {
    name: "Enter the name of the yacht.",
    position: "Enter your position.",
    startDate: "Choose the month and the year. They cannot be in the future.",
    endDate: "Choose the month and the year, or say that you still work here.",
  });
  const begun = {
    name: "Otel Deniz",
    position: "Waiter",
    startMonth: "2020-05",
    current: true,
  };
  assert.deepEqual(dialog.wrong(begun), {});
  assert.equal(
    dialog.wrong({ ...begun, elsewhere: true, name: "" }).name,
    "Enter the name of the company.",
  );
  assert.deepEqual(
    dialog.wrong({ ...begun, current: false, endMonth: "2020-04" }),
    { endDate: "The end cannot be before the start." },
  );
  // Half a date is none.
  assert.deepEqual(
    Object.keys(dialog.wrong({ ...begun, startMonth: "2020-" })),
    ["startDate"],
  );
  assert.deepEqual(Object.keys(dialog.wrong({ ...begun, size: "big" })), [
    "yachtSize",
  ]);
  // Elsewhere nobody asks for the length of a yacht.
  assert.deepEqual(
    dialog.wrong({ ...begun, elsewhere: true, size: "big" }),
    {},
  );
});

test("people without a word about them are left out", async () => {
  const nobody = { name: "", role: "", phone: "", email: " " };
  const dialog = open("ExperienceDialog", { experience: work() });
  const { entry } = await experienceOf(dialog, { references: [nobody, kaan] });
  assert.deepEqual(entry.references, [kaan]);
  const wrong = dialog.wrong({
    references: [nobody, { ...kaan, phone: "12" }, { ...nobody, role: "Chef" }],
  });
  // Each problem names the person it stands at.
  assert.deepEqual(Object.keys(wrong), ["references", "phone-1", "name-2"]);
});

test("the photo of an experience stays, changes or goes", async () => {
  const experience = work({ photo: "/api/photos/aurora" });
  const dialog = open("ExperienceDialog", { experience });
  const same = await dialog.save({});
  assert.deepEqual([...same.body.keys()], ["experience"]);
  const photo = new File(["x"], "deck.jpg");
  const changed = await dialog.save({ photo });
  assert.equal(changed.body.get("photo").name, "deck.jpg");
  const gone = await dialog.save({ photo: "" });
  assert.equal(gone.body.get("removePhoto"), "true");
  await dialog.removal.send();
  assert.deepEqual(dialog.requests.at(-1), {
    method: "DELETE",
    part: `/experiences/${experience.id}`,
  });
  assert.equal(
    open("ExperienceDialog", { experience: null }).removal,
    undefined,
  );
});

test("a paper is chosen from the list or named by its owner", async () => {
  const own = open("CertificateDialog", {
    profileId: profile.id,
    certificate: paper({ name: "Padi Open Water" }),
  });
  const { kind, name } = own.start;
  assert.equal(name, "Padi Open Water");
  assert.notEqual(kind, name);
  assert.deepEqual(own.wrong({ name: "" }), {
    name: "Enter the name of the document.",
  });

  const added = open("CertificateDialog", {
    profileId: profile.id,
    certificate: null,
  });
  assert.deepEqual(added.wrong({}), { name: "Choose the document first." });
  const { body, part } = await added.save({
    kind: "ENG1 Medical",
    validUntil: "2027-02-10",
    neverExpires: true,
  });
  assert.match(part, /^\/certificates\/[0-9a-f-]{36}$/);
  assert.deepEqual(body, {
    name: "ENG1 Medical",
    validUntil: "",
    neverExpires: true,
    onCv: true,
  });
});

test("the file of a paper stays, changes or goes", async () => {
  const dialog = open("CertificateDialog", {
    profileId: profile.id,
    certificate: paper({ hasFile: true, file: "https://signed.example/a" }),
  });
  assert.equal("file" in (await dialog.save({})).body, false);
  const file = new File(["x"], "passport.pdf");
  assert.equal((await dialog.save({ file })).body.file, "stored/passport.pdf");
  assert.equal((await dialog.save({ fileRemoved: true })).body.file, null);

  const { MemberApiError } = dialog.memberApi;
  const said = (code) => dialog.explain(new MemberApiError("No.", 400, code));
  assert.match(said("not_found"), /no longer/);
  assert.match(said("full"), /100/);
  assert.equal(said("rate_limited"), undefined);
});

/** A window as it looks when it opens. */
const draw = (name, props, language = "en") =>
  drawing({ language }).draw(`${folder}${name}.tsx`, name, {
    onClose() {},
    ...props,
  });

test("the windows ask in the language of the member", () => {
  const basics = draw("BasicsDialog", { profile }, "tr");
  for (const label of ["Ad soyad", "Pozisyon", "Konum", "Uyruk", "Telefon"]) {
    assert.match(readable(basics), new RegExp(label));
  }
  assert.match(basics, /value="\+90 532 111 22 33"/);
  assert.deepEqual(buttons(basics).slice(-2), ["Vazgeç", "Kaydet"]);

  const personal = readable(draw("PersonalDialog", { profile }, "tr"));
  assert.match(personal, /Cinsiyet Belirtilmedi Kadın Erkek/);

  const wishes = readable(draw("WishesDialog", { profile }, "tr"));
  assert.match(wishes, /20–40 m/);
  assert.match(wishes, /Özel yat/);
});

test("an experience shows only the fields it needs", () => {
  const [yacht, hotel] = sailor.experiences;
  const onYacht = readable(draw("ExperienceDialog", { experience: yacht }));
  assert.match(onYacht, /Name of the yacht/);
  assert.match(onYacht, /Type of yacht/);
  assert.match(onYacht, /28 of 600 characters/);
  // Whoever has named somebody finds them there.
  assert.match(onYacht, /Kaan Demir/);

  const elsewhere = readable(draw("ExperienceDialog", { experience: hotel }));
  assert.match(elsewhere, /Company/);
  assert.doesNotMatch(elsewhere, /Type of yacht|Name of the yacht/);

  const added = draw("ExperienceDialog", { experience: null });
  assert.ok(buttons(added).includes("Cancel"));
  assert.ok(!buttons(added).includes("Delete"));
});

test("a value from before the list stays one that can be chosen", () => {
  const experience = work({
    position: "CHASE BOAT CAPTAİN",
    yachtType: "Trimaran",
  });
  const html = draw("ExperienceDialog", { experience });
  assert.match(html, /<option value="Trimaran" selected="">/);
  assert.match(html, /CHASE BOAT CAPTAİN/);
});
