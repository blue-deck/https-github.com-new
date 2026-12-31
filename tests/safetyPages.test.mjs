import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const yachtId = "50000000-0000-4000-8000-000000000001";
const blockId = "70000000-0000-4000-8000-000000000001";
const safety = "app/components/safety";

test("a report asks what is wrong and offers the block with it", () => {
  const dialog = (props, language = "en") =>
    drawing({ language, account: signedIn("crew") }).draw(
      `${safety}/ReportDialog.tsx`,
      "ReportDialog",
      { blocked: false, onClose() {}, ...props },
    );
  const { reportReasons } = loadModule("app/lib/memberSubjects.ts");
  const captain = { kind: "captain", id: yachtId };
  const person = dialog({ subject: captain });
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
  assert.doesNotMatch(
    readable(dialog({ subject: captain, blocked: true })),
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

test("the settings list everybody who is blocked, as they were met", () => {
  const since = "2026-12-20T09:00:00Z";
  const dialog = (blocks, language = "en") =>
    drawing({
      language,
      account: signedIn("crew", { blocksPeople: true }),
      answers: { "/api/blocks": { blocks } },
    }).draw("app/[lang]/settings/BlockedPeopleDialog.tsx", "BlockedPeopleDialog", {
      onClose() {},
    });
  const html = dialog([
    { id: "1", since, knownAs: { kind: "person", name: "Kaan Demir" } },
    { id: "2", since, knownAs: { kind: "person", name: "" } },
  ]);
  const text = readable(html);
  assert.match(text, /Kaan Demir Blocked on 20 Dec 2026/);
  assert.match(text, /BlueDeck member Blocked on/);
  assert.equal(
    buttons(html).filter((label) => label === "Remove block").length,
    2,
  );
  assert.match(readable(dialog([], "tr")), /Kimseyi engellemediniz/);
});

const report = (change = {}) => ({
  id: "80000000-0000-4000-8000-000000000001",
  kind: "crew_member",
  subjectId: "80000000-0000-4000-8000-000000000002",
  reason: "false_information",
  note: "The photo is <b>not</b> theirs.",
  content: { position: "Stewardess", yacht: "M/Y Aurora", text: null },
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
const measures = ["No problem", "Suspend the account"];
/** The measures somebody can choose; none when nothing is left to decide. */
const choices = (html) =>
  /type="radio"/.test(html)
    ? measures.filter((measure) => readable(html).includes(measure))
    : [];

test("the administrator only gets the measures that are possible", () => {
  const html = decision();
  const text = readable(html);
  assert.match(text, /False information or a fake account/);
  assert.match(html, /The photo is &lt;b&gt;not&lt;\/b&gt; theirs/);
  assert.match(text, /Reports about this person 3/);
  assert.match(text, /Yacht M\/Y Aurora Position Stewardess/);
  assert.deepEqual(choices(html), measures);
  // Nobody can suspend an administrator.
  assert.deepEqual(
    choices(decision({ person: { ...report().person, administrator: true } })),
    ["No problem"],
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
  assert.equal(canBeLifted(decided("account_suspended")), true);
  assert.equal(
    canBeLifted(
      decided("account_suspended", { liftedAt: "2026-12-22T09:00:00Z" }),
    ),
    false,
  );

  const html = decision(decided("account_suspended"));
  assert.ok(buttons(html).includes("Open the account again"));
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
  assert.match(text, /Yanlış bilgi veya sahte hesap Mürettebat · Mert Işık ·/);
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
