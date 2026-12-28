/** Work the way the pages get it; `change` is what is different about it. */
export const work = (change = {}) => ({
  id: "a0000000-0000-4000-8000-000000000001",
  elsewhere: false,
  name: "S/Y Rüzgâr",
  position: "Deckhand",
  startDate: "2022-04-01",
  endDate: "2025-10-31",
  yachtType: "Sailing yacht",
  yachtProgram: "Charter",
  yachtSize: "32 m",
  location: "Göcek",
  duties: "Varnish, tenders and guests.",
  photo: "",
  referencesOnRequest: false,
  references: [],
  ...change,
});

export const kaan = {
  name: "Kaan Demir",
  role: "Captain",
  phone: "0532 000 11 22",
  email: "kaan@example.invalid",
};

export const paper = (change = {}) => ({
  id: "c0000000-0000-4000-8000-000000000001",
  name: "Passport",
  validUntil: "2031-05-01",
  neverExpires: false,
  onCv: true,
  hasFile: false,
  file: "",
  ...change,
});

/** Somebody who has opened an account and written nothing yet. */
export const beginner = {
  crewId: "3A77719F",
  name: "Mert Işık",
  photo: "",
  position: "",
  location: "",
  nationality: "",
  dateOfBirth: "",
  gender: "",
  maritalStatus: "",
  heightCm: null,
  weightKg: null,
  smoker: "",
  visibleTattoos: "",
  phone: "",
  email: "mert@example.invalid",
  about: "",
  languages: [],
  skills: [],
  strengths: [],
  seekingPositions: [],
  employmentTypes: [],
  preferredRegions: [],
  workPreferences: [],
  experiences: [],
};

/** Somebody who has filled in every part of their profile. */
export const sailor = {
  ...beginner,
  photo: "/api/photos/portrait",
  position: "Deckhand",
  location: "Bodrum",
  nationality: "Turkey",
  dateOfBirth: "1996-02-29",
  gender: "Male",
  maritalStatus: "Single",
  heightCm: 178,
  weightKg: 74,
  smoker: "No",
  visibleTattoos: "Yes",
  phone: "+90 532 111 22 33",
  about: "Four seasons on deck.\n\nI like a tidy yacht.",
  languages: [
    { name: "Turkish", level: "Native" },
    { name: "English", level: "Fluent" },
  ],
  skills: ["Tender driving", "Administration"],
  strengths: ["Reliable"],
  seekingPositions: ["Bosun"],
  employmentTypes: ["Seasonal"],
  preferredRegions: ["Mediterranean"],
  workPreferences: ["Private yacht", "20m-40m"],
  experiences: [
    work({ references: [kaan] }),
    work({
      id: "a0000000-0000-4000-8000-000000000002",
      elsewhere: true,
      name: "Otel Deniz",
      position: "Waiter",
      startDate: "2018-01-01",
      endDate: "2019-12-31",
      yachtType: "",
      yachtProgram: "",
      yachtSize: "",
      location: "Fethiye",
      duties: "",
      referencesOnRequest: true,
    }),
  ],
};

/** A CV as the server hands it out. */
export const cvOf = (person, change = {}) => ({
  ...person,
  certificates: [],
  photos: [],
  ...change,
});

/** A profile as its owner gets it. */
export const profileOf = (person, change = {}) => ({
  ...person,
  id: "40000000-0000-4000-8000-000000000001",
  availability: "Available",
  completion: { percent: 64, complete: false, missing: ["about", "skills"] },
  certificates: [],
  ...change,
});
