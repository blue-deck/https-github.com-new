import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import {
  applicationId,
  applicationRow,
  daysFromNow,
  jobId,
  jobRow,
} from "./helpers/jobs.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { employerJobPostFromRow, publicJobPostFromRow } = loadModule(
  "app/lib/jobPostsServer.ts",
);
const { ownJobApplicationFromRow } = loadModule(
  "app/lib/jobApplicationsServer.ts",
);

const job = (change) => employerJobPostFromRow(jobRow(change));
const draft = { status: "draft", published_at: null, closes_at: null };
const closed = (reason) => ({
  status: "closed",
  closure_reason: reason,
  closed_at: daysFromNow(-1),
});
const refusal = (from, status, code) =>
  Object.assign(new from.MemberApiError("Refused", status, code));

const posts = "/api/employer/job-posts";
const post = `${posts}/${jobId}`;
const allowed = { canPostJobs: true, postingStatus: "enabled" };

/** Draws a page with these answers; `refused` adds errors to them. */
function page(path, name, { props, refused, ...options } = {}) {
  const made = drawing(options);
  const answers = { ...options.answers };
  for (const [address, [status, code]] of Object.entries(refused || {})) {
    answers[address] = refusal(made, status, code);
  }
  return drawing({ ...options, answers }).draw(path, name, props);
}

test("the own job posts are grouped by what can be done with them", () => {
  const html = page("app/[lang]/hiring/JobPosts.tsx", "JobPosts", {
    language: "tr",
    answers: {
      [posts]: {
        capabilities: allowed,
        jobs: [
          job(),
          job({ ...draft, id: jobId.replace(/1$/, "2"), position: "Bosun" }),
          job({
            ...closed("filled"),
            id: jobId.replace(/1$/, "3"),
            position: "Chief Officer",
          }),
          // Over since a moment; the clock that closes it comes later.
          job({
            id: jobId.replace(/1$/, "4"),
            position: "Deckhand",
            closes_at: daysFromNow(-0.001),
          }),
        ],
        applications: { [jobId]: { total: 4, fresh: 2 } },
      },
    },
  });
  const text = readable(html);
  assert.match(
    text,
    /Yayında Hostes .*20 gün kaldı 2 yeni 4 başvuru Taslaklar .* Kapananlar/,
  );
  const [, finished] = text.split("Kapananlar");
  assert.match(finished, /Dolduruldu/);
  assert.match(finished, /Süresi doldu/);
  assert.ok(
    links(html).some(([, address]) => address === `/hiring/jobs/${jobId}`),
  );
  assert.ok(
    links(html).some(
      ([label, address]) =>
        label === "İlan ver" && address === "/hiring/jobs/new",
    ),
  );
});

test("an account that cannot post is told why, and gets no button for it", () => {
  const list = (capabilities) =>
    page("app/[lang]/hiring/JobPosts.tsx", "JobPosts", {
      answers: { [posts]: { capabilities, jobs: [], applications: {} } },
    });
  const crew = list({ canPostJobs: false, postingStatus: "enabled" });
  assert.match(readable(crew), /Captains and yacht companies post jobs here/);
  const paused = list({ canPostJobs: false, postingStatus: "suspended" });
  assert.match(readable(paused), /You cannot post jobs at the moment/);
  for (const html of [crew, paused]) {
    assert.ok(links(html).every(([label]) => label !== "Post a job"));
  }
  assert.match(
    readable(list(allowed)),
    /Post your first job/,
    "a new captain is invited to begin",
  );
});

test("a list that could not be read offers another attempt", () => {
  const html = page("app/[lang]/hiring/JobPosts.tsx", "JobPosts", {
    refused: { [posts]: [500, "failed"] },
  });
  assert.deepEqual(buttons(html), ["Try again"]);
  assert.doesNotMatch(readable(html), /Post your first job/);
});

function postPage(row, { deletable = false, language = "en", ...more } = {}) {
  return page("app/[lang]/hiring/jobs/[id]/JobPostPage.tsx", "JobPostPage", {
    language,
    props: { jobId },
    answers: { [post]: { job: job(row), deletable }, ...more.answers },
    ...more,
  });
}

test("each state of a job post offers what is possible in it", () => {
  const offers = (html) => [
    ...links(html).map(([label]) => label),
    ...buttons(html),
  ];
  assert.deepEqual(offers(postPage(draft, { deletable: true })), [
    "My job posts",
    "Complete and publish",
    "Delete",
  ]);
  assert.deepEqual(offers(postPage({})), [
    "My job posts",
    "Edit",
    "View",
    "Share",
    "Renew for a month",
    "Make a copy",
    "Take offline",
  ]);
  // Renewing right after publishing would change nothing worth a button.
  assert.ok(
    !offers(postPage({ closes_at: daysFromNow(30) })).includes(
      "Renew for a month",
    ),
  );
  assert.deepEqual(offers(postPage(closed("filled"))), [
    "My job posts",
    "Publish again",
  ]);
  assert.deepEqual(offers(postPage(closed("cancelled"), { deletable: true })), [
    "My job posts",
    "Publish again",
    "Delete",
  ]);
});

test("a job post says until when it is online", () => {
  assert.match(
    readable(postPage({}, { language: "tr" })),
    /İlan Yayında Yayın bitişi .*\(20 gün kaldı\)/,
  );
  assert.match(
    readable(postPage({ closes_at: daysFromNow(0.5) })),
    /Online until .*\(last day\)/,
  );
  assert.match(readable(postPage(closed("filled"))), /Filled Closed on/);
});

test("a job post of somebody else is a page that does not exist", () => {
  const html = page("app/[lang]/hiring/jobs/[id]/JobPostPage.tsx", "JobPostPage", {
    props: { jobId },
    refused: { [post]: [404, "job_not_found"] },
  });
  assert.match(readable(html), /This job post does not exist/);
  assert.ok(links(html).some(([, address]) => address === "/hiring"));
});

const applicant = {
  displayName: "Mert Işık",
  initials: "MI",
  profilePhotoUrl: "",
  currentPosition: "Stewardess",
  nationality: "Türkiye",
  experienceYears: 2,
  premiumProfile: false,
  availabilityStatus: "Available",
};
const application = (change = {}) => ({
  id: applicationId,
  jobPostId: jobId,
  applicationMode: "individual",
  coverNote: "I can start in May.",
  status: "submitted",
  version: 1,
  submittedAt: daysFromNow(-2),
  updatedAt: daysFromNow(-2),
  candidate: applicant,
  members: [{ id: "m1", isPrimary: true, candidate: applicant }],
  ...change,
});

test("applications are listed with their state and lead to the person", () => {
  const applications = `${post}/applications`;
  const list = (answer) =>
    page(
      "app/[lang]/hiring/jobs/[id]/JobPostApplications.tsx",
      "JobPostApplications",
      {
        language: "tr",
        props: { jobId },
        answers: { [applications]: answer },
      },
    );
  const html = list({
    total: 2,
    counts: { submitted: 1, hired: 1 },
    nextCursor: null,
    applications: [
      application(),
      application({
        id: applicationId.replace(/1$/, "2"),
        status: "hired",
        members: [
          { id: "m1", isPrimary: true, candidate: applicant },
          {
            id: "m2",
            isPrimary: false,
            candidate: {
              ...applicant,
              displayName: "Elif Kaya",
              currentPosition: "Chef",
            },
          },
        ],
      }),
    ],
  });
  const text = readable(html);
  assert.match(text, /Tümü 2 Yeni 1 İşe alındı 1/);
  assert.match(text, /Mert Işık Hostes · 2 yıl deneyim/);
  assert.match(text, /Mert Işık \+ Elif Kaya Hostes \+ Şef/);
  assert.equal(
    links(html)[0][1],
    `/hiring/jobs/${jobId}/applications/${applicationId}`,
  );
  assert.match(
    readable(
      list({ total: 0, counts: {}, applications: [], nextCursor: null }),
    ),
    /Henüz başvuru yok/,
  );
});

function applicationPage(change, { language = "en", availability } = {}) {
  const person = {
    ...applicant,
    publicCrewId: "3A77719F",
    portalAvailable: true,
    professionalSummary: "Two seasons.",
    referenceCount: 0,
    galleryPhotos: [],
    location: "",
    skills: [],
    characteristics: [],
    seekingPositions: [],
    workPreferences: [],
    employmentTypes: [],
    preferredLocations: [],
    languages: [],
    gender: "Male",
    maritalStatus: "",
    heightCm: 180,
    weightKg: null,
    smoker: "",
    visibleTattoos: "",
  };
  return page(
    "app/[lang]/hiring/jobs/[id]/applications/[applicationId]/ApplicationPage.tsx",
    "ApplicationPage",
    {
      language,
      account: signedIn("captain"),
      props: { jobId, applicationId },
      answers: {
        [`${post}/applications/${applicationId}`]: {
          job: {
            id: jobId,
            listingNumber: "25084",
            position: "Stewardess",
            version: 3,
            availability: availability || "active",
          },
          application: application(change),
          memberId: "m1",
          candidate: person,
        },
      },
    },
  );
}

test("the decision shows what comes next, and every one can be taken back", () => {
  const others = ["Send a message", "Report", "Block"];
  const decisions = (status, options) =>
    buttons(applicationPage({ status }, options)).filter(
      (button) => button && !others.includes(button),
    );
  assert.deepEqual(decisions("reviewing"), [
    "Shortlist",
    "Hired",
    "Not selected",
  ]);
  assert.deepEqual(decisions("shortlisted"), [
    "Hired",
    "Remove from shortlist",
    "Not selected",
  ]);
  assert.deepEqual(decisions("hired"), [
    "Add to my yacht",
    "Take job post offline",
    "Undo decision",
  ]);
  assert.deepEqual(decisions("hired", { availability: "filled" }), [
    "Add to my yacht",
    "Undo decision",
  ]);
  assert.deepEqual(decisions("rejected"), ["Undo decision"]);
});

test("an application shows the note, the CV and the personal details", () => {
  const html = applicationPage({ status: "reviewing" }, { language: "tr" });
  const text = readable(html);
  assert.match(text, /Adayın notu I can start in May\./);
  assert.match(text, /İlan Hostes #25084/);
  assert.match(text, /Boy 180 cm/);
  assert.match(text, /İşe başlayabilir Müsait/);
  assert.ok(links(html).some(([label]) => label === "CV’yi aç"));
  // The employer knows the full name, so nothing hints at a hidden one.
  assert.doesNotMatch(html, /lucide-lock-keyhole/);
});

test("a withdrawn application is explained instead of an empty page", () => {
  const html = page(
    "app/[lang]/hiring/jobs/[id]/applications/[applicationId]/ApplicationPage.tsx",
    "ApplicationPage",
    {
      props: { jobId, applicationId },
      refused: {
        [`${post}/applications/${applicationId}`]: [
          404,
          "application_not_found",
        ],
      },
    },
  );
  assert.match(readable(html), /The applicant may have withdrawn it/);
});

const mine = (change = {}, jobChange = {}) => ({
  ...ownJobApplicationFromRow(applicationRow(change)),
  isOwn: true,
  job: {
    id: jobId,
    listingNumber: "25084",
    title: "Stewardess",
    position: "Stewardess",
    department: "Interior",
    employmentType: "permanent",
    location: "Göcek, Türkiye",
    startDate: "2031-05-01",
    status: "published",
    jobAvailability: "active",
    ...jobChange,
  },
});

function myApplications(applications, { saved = [], ...options } = {}) {
  return page("app/[lang]/portal/applications/MyApplications.tsx", "MyApplications", {
    account: signedIn("crew"),
    props: { startsWithSaved: false, ...options.props },
    answers: {
      "/api/applications": {
        role: "crew",
        eligible: true,
        applications,
        ...options.answer,
      },
      "/api/jobs/saved": { jobs: saved },
    },
    language: options.language,
  });
}

test("own applications are split into running and finished ones", () => {
  const text = readable(
    myApplications(
      [
        mine(),
        mine({ status: "hired" }),
        // Nobody answers any more once the position is filled.
        mine({ status: "reviewing" }, { jobAvailability: "filled" }),
        // The employer may still choose after the post has run out.
        mine({ status: "shortlisted" }, { jobAvailability: "expired" }),
      ],
      { language: "tr" },
    ),
  );
  const [running, finished] = text
    .split("Süren başvurular")[1]
    .split("Sonuçlananlar");
  assert.match(running, /Gönderildi/);
  assert.match(running, /İlanın süresi doldu Kısa listedesiniz/);
  assert.match(finished, /İşe alındınız/);
  assert.match(finished, /Pozisyon doldu İnceleniyor/);
});

test("an account that hires is led to its job posts", () => {
  const html = myApplications([], { answer: { eligible: false } });
  assert.match(readable(html), /Applications are for crew and captains/);
  assert.ok(links(html).some(([, address]) => address === "/hiring"));
});

test("saved job posts lead to the post or can be taken off", () => {
  const publicJob = publicJobPostFromRow(jobRow());
  const html = myApplications([], {
    props: { startsWithSaved: true },
    saved: [
      { job: publicJob, availability: "active" },
      {
        job: { ...publicJob, id: jobId.replace(/1$/, "2"), position: "Bosun" },
        availability: "filled",
      },
    ],
  });
  const text = readable(html);
  assert.match(text, /Bosun .*Position filled Remove from saved/);
  assert.deepEqual(
    links(html)
      .map(([, address]) => address)
      .filter((address) => address.startsWith("/jobs/")),
    [`/jobs/${jobId}`],
  );
});

const own = (change = {}) => ({
  eligible: true,
  ownJob: false,
  role: "crew",
  application: null,
  canWithdraw: false,
  teamApplicationAllowed: false,
  teamMembers: [],
  ...change,
});

function panel(answer, { account = signedIn("crew"), ...options } = {}) {
  return page("app/[lang]/jobs/[id]/JobApplicationPanel.tsx", "JobApplicationPanel", {
    account,
    props: { jobId, language: options.language || "en" },
    answers: answer ? { [`/api/jobs/${jobId}/application`]: answer } : {},
    ...options,
  });
}

test("everybody who opens a job post reads what they can do", () => {
  const visitor = panel(null, { account: null });
  assert.deepEqual(links(visitor), [
    ["Log in to apply", `/login?next=%2Fjobs%2F${jobId}%23apply`],
    ["Create a crew account", `/signup/crew?next=%2Fjobs%2F${jobId}%23apply`],
  ]);
  assert.deepEqual(buttons(panel(own())), ["Apply"]);
  assert.match(
    readable(panel(own())),
    /your full CV with contact details .* Document files are never shared/,
  );

  const employer = panel(
    own({ eligible: false, ownJob: true, role: "captain" }),
  );
  assert.deepEqual(links(employer), [
    ["Manage job post", `/hiring/jobs/${jobId}`],
  ]);
  assert.match(
    readable(panel(own({ eligible: false }))),
    /does not take applications at the moment/,
  );
  const company = panel(own({ eligible: false, role: "management" }));
  assert.deepEqual(links(company), [["Post a job", "/hiring/jobs/new"]]);
});

test("an application that was sent can be followed and withdrawn", () => {
  const sent = (change, canWithdraw = true) =>
    panel(
      own({
        application: ownJobApplicationFromRow(applicationRow(change)),
        canWithdraw,
      }),
      { language: "tr" },
    );
  assert.match(readable(sent()), /Durum Gönderildi Başvuru tarihi/);
  assert.deepEqual(buttons(sent()), ["Geri çek"]);
  assert.deepEqual(buttons(sent({ status: "hired" })), []);
  const partner = sent({}, false);
  assert.deepEqual(buttons(partner), []);
  assert.match(readable(partner), /yalnızca gönderen kişi geri çekebilir/);
});

test("a team is offered only where there is somebody to apply with", () => {
  const partner = {
    relationshipId: "r1",
    fullName: "Elif Kaya",
    currentPosition: "Chef",
  };
  assert.deepEqual(buttons(panel(own({ teamApplicationAllowed: true }))), [
    "Apply",
  ]);
  assert.deepEqual(
    buttons(
      panel(own({ teamApplicationAllowed: true, teamMembers: [partner] })),
    ),
    ["Only me", "Together", "Apply"],
  );
});

test("the way to the form on a phone is there for those who can use it", () => {
  const shortcut = (answer, account = signedIn("crew")) =>
    links(
      page("app/[lang]/jobs/[id]/JobApplicationPanel.tsx", "ApplyShortcut", {
        account,
        props: { jobId, language: "en" },
        answers: answer ? { [`/api/jobs/${jobId}/application`]: answer } : {},
      }),
    );
  assert.deepEqual(shortcut(null, null), [["Apply", "#apply"]]);
  assert.deepEqual(shortcut(own()), [["Apply", "#apply"]]);
  assert.deepEqual(shortcut(own({ eligible: false })), []);
  assert.deepEqual(
    shortcut(own({ application: ownJobApplicationFromRow(applicationRow()) })),
    [],
  );
});

test("a job post shows every requirement in the language of the page", () => {
  const { parsePublicJob } = loadModule("app/[lang]/jobs/job-data.ts");
  const initialJob = parsePublicJob(
    JSON.parse(
      JSON.stringify(
        publicJobPostFromRow(
          jobRow({
            candidate_type: "team",
            required_languages: ["English", "Turkish"],
            required_visas: ["Schengen Visa"],
            smoker_policy: "non_smoker",
          }),
        ),
      ),
    ),
  );
  const html = page("app/[lang]/jobs/[id]/JobDetailClient.tsx", "JobDetailClient", {
    language: "tr",
    props: { jobId, initialJob },
    mocks: {
      "app/components/PublicSiteChrome.tsx": { PublicFooter: () => null },
    },
  });
  const text = readable(html);
  assert.match(html, /<h1[^>]*>Hostes<\/h1>/);
  assert.match(text, /İlan no #25084/);
  assert.match(text, /Maaş .*3\.500/);
  assert.match(text, /Çift veya ekip/);
  assert.match(text, /Yat deneyimi 1\+ yıl/);
  assert.match(text, /Diller İngilizce, Türkçe/);
  assert.match(text, /Vizeler Schengen/);
  assert.match(text, /Yat Marka ve model Benetti .*Kullanım Özel/);
  assert.match(text, /Sunulanlar Flights home/);
  assert.deepEqual(buttons(html).slice(0, 2), ["Kaydet", "Paylaş"]);
});

test("saving is offered to those who have such a list, and to visitors", () => {
  const save = (kind, account, answers = {}, look) =>
    page("app/components/SaveButton.tsx", "SaveButton", {
      account,
      props: { kind, id: jobId, page: "/jobs/1", look },
      answers,
    });
  assert.deepEqual(buttons(save("jobs", null)), ["Save"]);
  assert.deepEqual(buttons(save("jobs", signedIn("crew"))), ["Save"]);
  assert.deepEqual(buttons(save("jobs", signedIn("management"))), []);
  assert.deepEqual(buttons(save("crew", signedIn("crew"))), []);
  assert.deepEqual(buttons(save("crew", signedIn("owner"))), ["Save"]);

  const list = { "/api/jobs/saved": { jobs: [{ job: { id: jobId } }] } };
  const saved = save("jobs", signedIn("crew"), list);
  assert.deepEqual(buttons(saved), ["Saved"]);
  assert.match(saved, /aria-pressed="true"/);
  assert.deepEqual(buttons(save("jobs", signedIn("crew"), list, "icon")), [
    "Remove from saved",
  ]);
});

test("saved crew stay a private list, with those who left counted", () => {
  const path = "app/[lang]/find-crew/saved/SavedCrew.tsx";
  const list = (answer) =>
    page(path, "SavedCrew", {
      language: "tr",
      answers: { "/api/find-crew/saved": answer },
    });
  const html = list({
    crew: [
      {
        crewId: "3A77719F",
        displayName: "M•••• I••••",
        initials: "MI",
        profilePhotoUrl: "",
        currentPosition: "Stewardess",
        nationality: "Türkiye",
        location: "",
        availabilityStatus: "Available",
      },
    ],
    hidden: 2,
  });
  assert.match(readable(html), /M•••• I•••• Hostes · Türkiye Müsait/);
  assert.match(
    readable(html),
    /Kaydettiğiniz 2 kişi şu anda listede görünmüyor/,
  );
  assert.ok(
    links(html).some(([, address]) => address === "/find-crew/3A77719F"),
  );
  assert.match(
    readable(list({ crew: [], hidden: 0 })),
    /Henüz kimseyi kaydetmediniz/,
  );
  const crewAccount = page(path, "SavedCrew", {
    refused: { "/api/find-crew/saved": [403, "hiring_account_required"] },
  });
  assert.match(readable(crewAccount), /for captain and yacht accounts/);
});
