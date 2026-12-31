import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { drawing } from "./helpers/drawing.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { folder, page } from "./helpers/yachtPage.mjs";

const { modulesFor, yachtModules } = loadModule(`${folder}/modules.ts`);
const { moduleState } = loadModule(`${folder}/moduleState.ts`);

const me = "P1";
const work = (change) => ({
  id: "W1",
  number: 1,
  kind: "defect",
  title: "Bilge pump is leaking",
  department: "Engine",
  place: "Engine room",
  priority: "normal",
  status: "open",
  dueDate: null,
  personId: "",
  personName: "",
  createdAt: "2026-12-30T08:00:00Z",
  doneAt: null,
  photo: "",
  ...change,
});
const summary = (change) => ({
  crew: 2,
  openWork: 0,
  urgentWork: 0,
  lateWork: 0,
  maintenance: { services: 0, late: 0, soon: 0 },
  stock: { items: 0, missing: 0, expired: 0 },
  log: { entries: 0, distance: 0 },
  rest: { keepers: 0, broken: 0, missing: 0 },
  documents: 0,
  captain: null,
  ...change,
});
const captainSummary = (change) => ({
  crewWithExpiredPapers: 0,
  crewWithExpiringPapers: 0,
  waitingInvitations: 0,
  openChecklists: 0,
  lateChecklists: 0,
  finishedChecklists: 0,
  expiredDocuments: 0,
  expiringDocuments: 0,
  ...change,
});

/** The yacht as the captain gets it. */
const forCaptain = (change) => ({
  yacht: {
    id: "Y1",
    name: "M/Y Aurora",
    yachtType: "motor_yacht",
    model: "Sirena 88",
    crewSize: 8,
    flag: "TR",
    photoUrl: "",
  },
  place: "captain",
  boarding: null,
  mine: { checklists: [], work: [], services: [] },
  summary: summary({ captain: captainSummary() }),
  ...change,
});
const forCrew = (change) =>
  forCaptain({
    place: "crew",
    boarding: {
      membershipId: "M1",
      captainName: "Kaan Demir",
      position: "Deckhand",
      department: "Deck",
      since: "2026-05-01",
    },
    summary: summary(),
    ...change,
  });

const overviewAt = "/api/yachts/Y1?today=2026-12-31";
const yachtPage = (overview, more) =>
  page("YachtPage", { [overviewAt]: overview }, more);

test("every part of a yacht has a page and a name", () => {
  for (const [name, { path, en, tr }] of Object.entries(yachtModules)) {
    assert.ok(en && tr, name);
    const file = `../${folder}${path}/page.tsx`;
    assert.ok(existsSync(new URL(file, import.meta.url)), file);
  }
  assert.deepEqual(modulesFor("captain"), Object.keys(yachtModules));
  // These hold the papers of everybody, and every expense.
  for (const name of ["crewList", "report"]) {
    assert.ok(!modulesFor("crew").includes(name), name);
  }
});

test("the captain finds every part, and what waits there first", () => {
  const { links, actions, text } = yachtPage(
    forCaptain({
      summary: summary({
        crew: 3,
        openWork: 6,
        urgentWork: 1,
        lateWork: 2,
        maintenance: { services: 7, late: 0, soon: 2 },
        stock: { items: 40, missing: 3, expired: 0 },
        log: { entries: 5, distance: 110.5 },
        rest: { keepers: 2, broken: 1, missing: 2 },
        documents: 4,
        captain: captainSummary({
          openChecklists: 3,
          lateChecklists: 2,
          finishedChecklists: 1,
          crewWithExpiringPapers: 1,
          waitingInvitations: 2,
          expiredDocuments: 1,
        }),
      }),
    }),
  );
  assert.deepEqual(links, [
    ["Yatlarım", "/yachts"],
    ["Arızalar ve işler 1 acil 6 açık", "/yachts/Y1/work"],
    ["Bakım 2 yaklaştı 7 bakım planlı", "/yachts/Y1/maintenance"],
    ["Kontrol listeleri 2 gecikti 3 açık", "/yachts/Y1/checklists"],
    ["Seyir defteri Bu ay 110,5 mil", "/yachts/Y1/logbook"],
    ["Envanter 3 alınacak 40 kalem", "/yachts/Y1/inventory"],
    ["Masraflar Fişler, ay ay", "/yachts/Y1/expenses"],
    [
      "Dinlenme saatleri 1 ihlal Çalışma ve dinlenme, gün gün",
      "/yachts/Y1/rest",
    ],
    ["Mürettebat 1 belge 3 kişi", "/yachts/Y1/crew"],
    ["Belgeler 1 doldu 4 belge", "/yachts/Y1/documents"],
    ["Aylık rapor Yat sahibine tek PDF", "/yachts/Y1/report"],
    [
      "IMO mürettebat listesi Ekibinizden doldurulur",
      "/yachts/Y1/imo-crew-list",
    ],
  ]);
  assert.deepEqual(actions, ["Arıza bildir", "Bilgileri düzenle", "Yatı sil"]);
  assert.match(text, /Yat hakkında .*Motor yat .*Sirena 88/);
  assert.doesNotMatch(text, /Yattan ayrıl/);
});

test("the crew finds the own tasks, and the way to leave", () => {
  const { links, actions, text } = yachtPage(
    forCrew({
      mine: {
        checklists: [
          {
            id: "C1",
            title: "Deck wash",
            dueDate: "2026-12-30",
            done: 1,
            total: 4,
            sentBack: false,
          },
        ],
        work: [
          work({ status: "doing", personId: me, personName: "Elif Kaya" }),
        ],
        services: [
          {
            id: "S1",
            yachtId: "Y1",
            title: "Engine oil and filter",
            equipmentId: "E1",
            equipmentName: "Main engine",
            equipmentKind: "engine",
            personId: me,
            hours: 1240,
            everyHours: 250,
            nextDueOn: null,
            nextDueHours: 1250,
          },
        ],
      },
      summary: summary({ openWork: 1, documents: 2 }),
    }),
    { language: "en" },
  );
  assert.deepEqual(links, [
    ["My yachts", "/yachts"],
    ["Defects and work 1 open", "/yachts/Y1/work"],
    ["Maintenance Never miss a service", "/yachts/Y1/maintenance"],
    ["Checklists 1 late 1 to do", "/yachts/Y1/checklists"],
    ["Logbook Voyages, fuel, drills", "/yachts/Y1/logbook"],
    ["Inventory What is on board", "/yachts/Y1/inventory"],
    ["Expenses Receipts, month by month", "/yachts/Y1/expenses"],
    ["Hours of rest Work and rest, day by day", "/yachts/Y1/rest"],
    ["Crew 2 people", "/yachts/Y1/crew"],
    ["Documents 2 documents", "/yachts/Y1/documents"],
    [
      "Bilge pump is leaking #1 · Engine room In progress",
      "/yachts/Y1/work/W1",
    ],
    [
      "Engine oil and filter Main engine 10 hours left",
      "/yachts/Y1/maintenance/E1",
    ],
    ["Deck wash 1 of 4 done Late · 30 Dec", "/crew/tasks/C1"],
  ]);
  assert.match(text, /Deckhand · Kaan Demir/);
  assert.deepEqual(actions, ["Report a defect", "Leave the yacht"]);
});

test("a yacht where nothing waits says so, or how to begin", () => {
  const said = (name, overview, language = "tr") => {
    const { text, waits } = moduleState(name, overview, language);
    assert.equal(waits, undefined, name);
    return text;
  };
  const empty = forCaptain({
    summary: summary({ crew: 0, captain: captainSummary() }),
  });
  assert.equal(said("work", empty), "Her şey yolunda");
  assert.equal(said("checklists", empty), "Yapılacakları verin");
  assert.equal(said("crew", empty), "Ekibinizi davet edin");
  assert.equal(said("documents", empty, "en"), "Never miss an expiry date");
  assert.equal(said("checklists", forCrew(), "en"), "Nothing to do");
  assert.equal(said("documents", forCrew()), "Henüz paylaşılan yok");
});

test("why a yacht cannot be shown is said, with a way on", () => {
  const { MemberApiError } = drawing();
  const failed = (status, code) =>
    yachtPage(new MemberApiError("No", status, code), { language: "en" });
  assert.deepEqual(failed(404, "not_found").links, [["My yachts", "/yachts"]]);
  assert.deepEqual(failed(403, "captain_only").links, [
    ["Back to the yacht", "/yachts/Y1"],
  ]);
  assert.deepEqual(failed(503, "").actions, ["Try again"]);
});

test("beside every page stand the parts of the yacht", () => {
  const frame = (overview, path) =>
    page(
      "YachtFrame",
      { [overviewAt]: overview },
      { path, props: { children: "The page" } },
    );
  const { html, places, text } = frame(
    forCaptain({
      summary: summary({
        openWork: 6,
        urgentWork: 1,
        captain: captainSummary({ openChecklists: 3 }),
      }),
    }),
    "/work/W1",
  );
  assert.deepEqual(
    places,
    Object.values(yachtModules).map(({ path }) => `/yachts/Y1${path}`),
  );
  assert.match(html, /aria-current="page" href="\/yachts\/Y1\/work"/);
  assert.equal(html.split("aria-current").length, 2, "one of them is open");
  assert.match(html, /data-tone="danger">6</);
  assert.match(html, /data-tone="info">3</);
  assert.match(text, /The page$/);
  // Nothing stands there before the yacht is known.
  assert.deepEqual(frame(undefined, "").places, []);
  assert.match(frame(undefined, "").text, /^The page$/);
});

const list = (change) => ({
  yacht: { id: "Y1", name: "M/Y Aurora" },
  me: { profileId: me },
  department: "Deck",
  isCaptain: false,
  people: [
    { profileId: "P0", name: "Kaan Demir", position: "Captain" },
    { profileId: me, name: "Elif Kaya", position: "Deckhand" },
  ],
  places: [],
  open: [],
  finished: 0,
  ...change,
});
const workPage = (data, more) =>
  page("work/WorkPage", { "/api/yachts/Y1/work": data }, more);

test("open work stands in the order of what is urgent", () => {
  const open = [
    work({ id: "W1", number: 1 }),
    work({ id: "W2", number: 2, title: "Life raft", dueDate: "2026-12-28" }),
    work({ id: "W3", number: 3, title: "Fire pump", priority: "urgent" }),
    work({
      id: "W4",
      number: 4,
      kind: "work",
      title: "Rail",
      status: "waiting",
      personId: me,
      personName: "Elif Kaya",
      dueDate: "2026-12-31",
    }),
  ];
  const { links, actions } = workPage(list({ open }));
  assert.deepEqual(links, [
    ["M/Y Aurora", "/yachts/Y1"],
    ["Fire pump #3 · Makine dairesi Acil", "/yachts/Y1/work/W3"],
    ["Life raft #2 · Makine dairesi Gecikti · 28 Ara", "/yachts/Y1/work/W2"],
    [
      "Rail #4 · Makine dairesi · Elif Kaya Bekliyor Bugün",
      "/yachts/Y1/work/W4",
    ],
    ["Bilge pump is leaking #1 · Makine dairesi", "/yachts/Y1/work/W1"],
  ]);
  assert.deepEqual(actions, [
    "İş ekle",
    "Arıza bildir",
    "Açık 4",
    "Benim 1",
    "Biten 0",
    "Listeyi PDF olarak kaydet",
  ]);
  const mine = workPage(list({ open }), { path: "/work?show=mine" });
  assert.deepEqual(
    mine.links.slice(1).map(([, href]) => href),
    ["/yachts/Y1/work/W4"],
  );
});

test("an empty list says what it is for", () => {
  assert.match(workPage(list()).text, /Her şey yolunda Bir sorun gören/);
  assert.match(
    workPage(list(), { language: "en", path: "/work?show=mine" }).text,
    /Nothing is waiting for you/,
  );
  assert.match(
    workPage(list(), { language: "en", path: "/work?show=done" }).text,
    /Nothing finished yet/,
  );
});

const detail = (change, page = {}) => ({
  yacht: { id: "Y1", name: "M/Y Aurora" },
  me: { profileId: me },
  isCaptain: false,
  people: [{ profileId: me, name: "Elif Kaya", position: "Deckhand" }],
  places: [],
  work: {
    ...work(),
    details: "",
    outcome: "",
    createdBy: "Kaan Demir",
    doneBy: "",
    photos: [],
    notes: [],
    mayEdit: false,
    ...change,
  },
  ...page,
});
const orderPage = (data, more) =>
  page("work/[workId]/WorkOrderPage", { "/api/yachts/Y1/work/W1": data }, more);

test("everybody can move work on and take it over; not everybody edits it", () => {
  const free = orderPage(detail());
  for (const action of ["Açık", "Yapılıyor", "Bekliyor", "Bitti"]) {
    assert.ok(free.actions.includes(action), action);
  }
  assert.ok(free.actions.includes("Ben yapacağım"));
  assert.ok(!free.actions.includes("Düzenle"));
  assert.match(free.text, /Bilge pump is leaking #1 · Arıza/);

  const own = orderPage(
    detail({ personId: me, personName: "Elif Kaya", mayEdit: true }),
  );
  assert.ok(own.actions.includes("Bırak"));
  assert.ok(own.actions.includes("Düzenle"));
  assert.ok(!own.actions.includes("Ben yapacağım"));

  // Somebody without a crew profile, such as an owner, takes nothing over.
  const owner = orderPage(detail({}, { me: { profileId: "" } }));
  assert.ok(!owner.actions.includes("Ben yapacağım"));
});

test("the history says what happened in words", () => {
  const note = (id, change) => ({
    id,
    kind: "status",
    text: "",
    to: "",
    by: "Elif Kaya",
    at: "2026-12-30T09:00:00Z",
    ...change,
  });
  const { text } = orderPage(
    detail({
      status: "done",
      doneBy: "Elif Kaya",
      doneAt: "2026-12-30T12:00:00Z",
      outcome: "Seal replaced",
      notes: [
        note("N1", { to: "waiting" }),
        note("N2", { kind: "person", to: "Elif Kaya", by: "Kaan Demir" }),
        note("N3", { kind: "note", text: "Part is ordered" }),
        note("N4", { kind: "priority", to: "urgent", by: "" }),
      ],
    }),
    { language: "en" },
  );
  assert.match(text, /Seal replaced/);
  for (const words of [
    /Elif Kaya.*Waiting/,
    /Kaan Demir.*Elif Kaya/,
    /Elif Kaya Part is ordered/,
    /A former member.*Urgent/,
  ]) {
    assert.match(text, words);
  }
});

test("an entry that is gone leads back to the list", () => {
  const { MemberApiError } = drawing();
  const { links, text } = orderPage(
    new MemberApiError("Gone", 404, "record_not_found"),
    { language: "en" },
  );
  assert.deepEqual(links, [["Defects and work", "/yachts/Y1/work"]]);
  assert.doesNotMatch(text, /Yacht not found/);
});
