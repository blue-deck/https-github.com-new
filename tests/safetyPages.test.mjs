import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const crewId = "3A77719F";
const jobId = "50000000-0000-4000-8000-000000000001";
const blockId = "70000000-0000-4000-8000-000000000001";
const safety = "app/components/safety";
/** An account with at least one block. */
const cautious = (role) => signedIn(role, { blocksPeople: true });

test("a report asks what is wrong and offers the block with it", () => {
  const dialog = (props, language = "en") =>
    drawing({ language, account: signedIn("crew") }).draw(
      `${safety}/ReportDialog.tsx`,
      "ReportDialog",
      { blocked: false, onClose() {}, ...props },
    );
  const { reportReasons } = loadModule("app/lib/memberSubjects.ts");
  const person = dialog({ subject: { kind: "crew", id: crewId } });
  assert.equal(
    person.match(/type="radio"/g).length,
    reportReasons.length,
    "every reason can be chosen",
  );
  assert.doesNotMatch(person, /checked=""/);
  assert.match(readable(person), /Nobody is told who reported them/);
  assert.match(readable(person), /Also block this person/);

  // Whoever reports a conversation knows that others will read it.
  assert.match(
    readable(dialog({ subject: { kind: "conversation", id: blockId } }, "tr")),
    /son 30 mesaj da eklenir/,
  );
  assert.match(
    readable(dialog({ subject: { kind: "job", id: jobId } }, "tr")),
    /İlan sahibini de engelle/,
  );
  assert.doesNotMatch(
    readable(dialog({ subject: { kind: "crew", id: crewId }, blocked: true })),
    /Also block/,
  );
});

test("every reason and subject of a report has a name in both languages", () => {
  const { reportReasons, subjectKinds } = loadModule(
    "app/lib/memberSubjects.ts",
  );
  const { reportReasonLabel, reportSubjectLabel } = loadModule(
    "app/lib/reportLabels.ts",
  );
  for (const [values, label] of [
    [reportReasons, reportReasonLabel],
    [subjectKinds, reportSubjectLabel],
  ]) {
    for (const language of ["en", "tr"]) {
      const names = values.map((value) => label(value, language));
      assert.ok(names.every(Boolean));
      assert.equal(new Set(names).size, names.length, names.join(", "));
    }
  }
});

const profile = {
  crewId,
  publicCrewId: crewId,
  displayName: "M•••• I••••",
  initials: "MI",
  profilePhotoUrl: "",
  currentPosition: "Stewardess",
  availabilityStatus: "Available",
  premiumProfile: false,
  experienceYears: 2,
  yachtExperienceYears: 2,
  otherExperienceYears: 0,
  referenceCount: 1,
  professionalSummary: "",
  galleryPhotos: [],
  nationality: "",
  location: "",
  skills: [],
  characteristics: [],
  seekingPositions: [],
  workPreferences: [],
  employmentTypes: [],
  preferredLocations: [],
  languages: [],
  hasTeamCouple: false,
};

test("a blocked profile only offers to end the block", () => {
  const page = (account, block) =>
    drawing({
      account,
      answers: {
        [`/api/blocks?kind=crew&id=${crewId}`]: { blockId: block },
        "/api/find-crew/saved": { crew: [], hidden: 0 },
      },
      mocks: {
        "app/components/site/SiteFooter.tsx": { SiteFooter: () => null },
      },
    }).draw(
      "app/[lang]/find-crew/[crewId]/PublicCrewProfile.tsx",
      "PublicCrewProfile",
      { profile },
    );
  const blocked = page(cautious("captain"), blockId);
  assert.deepEqual(buttons(blocked), ["Remove block", "Report"]);
  assert.match(readable(blocked), /You blocked this person/);
  assert.ok(!links(blocked).some(([label]) => label === "Open CV"));
  // Somebody else is blocked, not this person.
  assert.deepEqual(buttons(page(cautious("captain"), null)), [
    "Invite to my yacht",
    "Save",
    "Report",
    "Block",
  ]);
  // Nobody reports or blocks themselves.
  const own = page(signedIn("crew", { crewId: crewId.toLowerCase() }));
  assert.deepEqual(buttons(own), []);
});

test("no question about blocks leaves the page while there are none", () => {
  const made = drawing({ account: signedIn("captain") });
  made.draw(
    "app/[lang]/find-crew/[crewId]/PublicCrewProfile.tsx",
    "PublicCrewProfile",
    { profile },
  );
  assert.ok(!made.requested.some((address) => /blocks/.test(address || "")));
});

test("nobody applies to an employer they blocked", () => {
  const answers = (block, ownJob = false) => ({
    [`/api/blocks?kind=job&id=${jobId}`]: { blockId: block },
    [`/api/jobs/${jobId}/application`]: {
      eligible: true,
      ownJob,
      role: "crew",
      application: null,
      team: null,
    },
  });
  const path = "app/[lang]/jobs/[id]/JobApplicationPanel.tsx";
  const blocked = drawing({
    language: "tr",
    account: cautious("crew"),
    answers: answers(blockId),
  });
  const panel = blocked.draw(path, "JobApplicationPanel", { jobId });
  assert.match(readable(panel), /Bu ilanın sahibini engellediniz/);
  assert.deepEqual(buttons(panel), ["Engeli kaldır"]);

  const below = (account, given) =>
    buttons(
      drawing({ language: "tr", account, answers: given }).draw(
        path,
        "JobSafety",
        { jobId },
      ),
    );
  assert.deepEqual(below(cautious("crew"), answers(blockId)), ["Şikâyet et"]);
  const both = ["Şikâyet et", "İlan sahibini engelle"];
  assert.deepEqual(below(signedIn("crew"), answers(null)), both);
  assert.deepEqual(below(null, {}), both);
  // The own job post needs neither.
  assert.deepEqual(below(signedIn("captain"), answers(null, true)), []);
});

test("the settings list everybody who is blocked, as they were met", () => {
  const since = "2026-12-20T09:00:00Z";
  const dialog = (blocks, language = "en") =>
    drawing({
      language,
      account: cautious("crew"),
      answers: { "/api/blocks": { blocks } },
    }).draw("app/[lang]/settings/BlockedPeopleDialog.tsx", "BlockedPeopleDialog", {
      onClose() {},
    });
  const html = dialog([
    { id: "1", since, knownAs: { kind: "person", name: "Kaan Demir" } },
    { id: "2", since, knownAs: { kind: "person", name: "" } },
    {
      id: "3",
      since,
      knownAs: { kind: "crew", crewId, position: "Stewardess" },
    },
    // An employer has no name on a job post, and gets none here.
    {
      id: "4",
      since,
      knownAs: { kind: "job", title: "Deckhand", number: "31079" },
    },
  ]);
  const text = readable(html);
  assert.match(text, /Kaan Demir Blocked on 20 Dec 2026/);
  assert.match(text, /BlueDeck member Blocked on/);
  assert.match(text, /Crew ID 3A77719F Stewardess · Blocked on/);
  assert.match(text, /Deckhand #31079 Employer of this job post · Blocked/);
  assert.equal(
    buttons(html).filter((label) => label === "Remove block").length,
    4,
  );
  assert.match(readable(dialog([], "tr")), /Kimseyi engellemediniz/);
});

const report = (change = {}) => ({
  id: "80000000-0000-4000-8000-000000000001",
  kind: "crew",
  subjectId: "80000000-0000-4000-8000-000000000002",
  reason: "false_information",
  note: "The photo is <b>not</b> theirs.",
  content: { crewId, position: "Stewardess", location: "Bodrum", text: null },
  createdAt: "2026-12-20T09:00:00Z",
  status: "open",
  outcome: null,
  decidedAt: null,
  decisionNote: "",
  liftedAt: null,
  reporter: "Kaan Demir",
  person: {
    name: "Mert Işık",
    email: "mert@example.invalid",
    role: "crew",
    administrator: false,
    suspended: false,
    reports: 3,
  },
  ...change,
});

function decision(change, language = "en") {
  return drawing({ language, account: signedIn("owner") }).draw(
    "app/[lang]/admin/reports/ReportDecisionDialog.tsx",
    "ReportDecisionDialog",
    { report: report(change), onClose() {} },
  );
}
const measures = [
  "No problem",
  "Hide the profile",
  "Remove the job post",
  "Suspend the account",
];
/** The measures somebody can choose; none when nothing is left to decide. */
const choices = (html) =>
  /type="radio"/.test(html)
    ? measures.filter((measure) => readable(html).includes(measure))
    : [];

test("the administrator only gets the measures that are possible", () => {
  const html = decision();
  const text = readable(html);
  assert.match(text, /False information or a fake profile/);
  assert.match(html, /The photo is &lt;b&gt;not&lt;\/b&gt; theirs/);
  assert.match(text, /Reports about this person 3/);
  assert.deepEqual(choices(html), [
    "No problem",
    "Hide the profile",
    "Suspend the account",
  ]);
  assert.deepEqual(
    choices(decision({ kind: "job", content: { title: "Bosun" } })),
    ["No problem", "Remove the job post", "Suspend the account"],
  );
  // There is nothing to take down in a conversation.
  assert.deepEqual(
    choices(decision({ kind: "conversation", content: { messages: [] } })),
    ["No problem", "Suspend the account"],
  );
  assert.deepEqual(
    choices(decision({ person: { ...report().person, administrator: true } })),
    ["No problem", "Hide the profile"],
  );
});

test("the reported messages say who wrote them", () => {
  const at = "2026-12-20T08:00:00Z";
  const text = readable(
    decision(
      {
        kind: "conversation",
        reporter: null,
        content: {
          messages: [
            { from: "reporter", text: "Who are you?", at },
            { from: "reported", text: "Send 500 euro", at },
          ],
        },
      },
      "tr",
    ),
  );
  assert.match(text, /Şikâyet eden Who are you\?/);
  assert.match(text, /Şikâyet edilen Send 500 euro/);
  // The person who reported it has left BlueDeck since then.
  assert.match(text, /Şikâyet eden Silinmiş hesap/);
});

test("a measure can be taken back while it is in force", () => {
  const { canBeLifted } = loadModule("app/lib/adminReports.ts");
  const decided = (outcome, change = {}) =>
    report({
      status: "closed",
      outcome,
      decidedAt: "2026-12-21T09:00:00Z",
      ...change,
    });
  assert.equal(canBeLifted(decided("no_problem")), false);
  assert.equal(canBeLifted(decided("content_removed")), true);
  // A job post that was taken down is over; the employer makes a new one.
  assert.equal(canBeLifted(decided("content_removed", { kind: "job" })), false);
  assert.equal(
    canBeLifted(decided("account_suspended", { kind: "job" })),
    true,
  );
  assert.equal(
    canBeLifted(
      decided("account_suspended", { liftedAt: "2026-12-22T09:00:00Z" }),
    ),
    false,
  );

  const html = decision(decided("content_removed"));
  assert.ok(buttons(html).includes("Show the profile again"));
  assert.deepEqual(choices(html), []);
  assert.ok(
    !buttons(decision(decided("no_problem"))).some((label) =>
      /again|Save/.test(label),
    ),
  );
});

test("the reports page lists what waits, for administrators only", () => {
  const path = "app/[lang]/admin/reports/AdminReportsPage.tsx";
  const address = "/api/admin/reports?status=open";
  const page = (answer) =>
    drawing({
      language: "tr",
      account: signedIn("owner"),
      answers: { [address]: answer },
    }).draw(path, "AdminReportsPage");
  const text = readable(page({ reports: [report()], more: true }));
  assert.match(text, /Yanlış bilgi veya sahte profil Profil · Mert Işık ·/);
  assert.match(text, /En yeni 100 şikâyet/);
  assert.match(
    readable(page({ reports: [], more: false })),
    /Açık şikâyet yok/,
  );
  const { MemberApiError } = drawing();
  const denied = page(new MemberApiError("No", 403, "administrator_only"));
  assert.match(readable(denied), /yöneticileri içindir/);
  assert.deepEqual(buttons(denied), []);
});

test("the dashboard says what is new", () => {
  const part = (name, answers = {}) =>
    readable(
      drawing({ account: signedIn("owner"), answers }).draw(
        "app/[lang]/dashboard/DashboardMessages.tsx",
        name,
      ),
    );
  const messages = (conversations) =>
    part("DashboardMessages", {
      "/api/notifications/unread": { notifications: 5, conversations },
    });
  assert.match(messages(2), /2 new/);
  assert.doesNotMatch(messages(0), /new/);
  assert.doesNotMatch(part("DashboardMessages"), /new/);
  const overview = "/api/admin/overview";
  assert.match(
    part("DashboardAdministration", {
      [overview]: { reports: 1, siteErrors: 9 },
    }),
    /1 report(?!s)/,
  );
  assert.match(
    part("ProfileHiddenNote"),
    /Your profile is not shown .* Contact support/,
  );
});

test("the page behind a window stays where it is until the last one closes", (t) => {
  const { holdPageScroll } = loadModule("app/lib/pageScroll.ts");
  const style = { overflow: "", paddingRight: "4px" };
  const previous = { window: globalThis.window, document: globalThis.document };
  globalThis.window = { innerWidth: 1_000 };
  globalThis.document = { documentElement: { style, clientWidth: 985 } };
  t.after(() => Object.assign(globalThis, previous));

  const first = holdPageScroll();
  const second = holdPageScroll();
  // The room of the scrollbar stays, so nothing jumps sideways.
  assert.deepEqual(style, { overflow: "hidden", paddingRight: "15px" });
  first();
  first();
  assert.equal(style.overflow, "hidden");
  second();
  assert.deepEqual(style, { overflow: "", paddingRight: "4px" });
});
