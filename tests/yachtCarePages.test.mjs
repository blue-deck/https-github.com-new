import assert from "node:assert/strict";
import test from "node:test";
import { page } from "./helpers/yachtPage.mjs";

const writer = {
  createdBy: "Elif Kaya",
  createdAt: "2026-12-01T08:00:00Z",
  changedBy: "",
  changedAt: "",
  mayEdit: true,
  mayDelete: true,
};
const place = {
  yacht: { id: "Y1", name: "M/Y Aurora" },
  me: { profileId: "P1" },
  isCaptain: true,
};
const people = [
  { profileId: "P1", name: "Elif Kaya", position: "", isCaptain: false },
];
const engine = {
  ...writer,
  id: "E1",
  kind: "engine",
  name: "Sancak makine",
  maker: "Volvo Penta",
  model: "D6",
  serialNumber: "2006",
  place: "Engine room",
  details: "",
  hours: 1240.5,
  hoursOn: "2026-12-20",
};
const raft = {
  ...engine,
  id: "E2",
  kind: "safety",
  name: "Can salı",
  maker: "",
  model: "",
  place: "",
  hours: null,
  hoursOn: null,
};
const service = (change) => ({
  ...writer,
  id: "S1",
  equipmentId: "E1",
  title: "Engine oil and filter",
  details: "",
  everyMonths: 12,
  everyHours: 250,
  lastDoneOn: "2026-06-01",
  lastDoneHours: 985,
  nextDueOn: "2027-06-01",
  nextDueHours: 1235,
  personId: "P1",
  personName: "Elif Kaya",
  ...change,
});
const services = [
  service({
    id: "S2",
    title: "Zinc anodes",
    everyMonths: 6,
    everyHours: null,
    nextDueOn: null,
    nextDueHours: null,
    personName: "",
  }),
  service(),
  service({
    id: "S3",
    equipmentId: "E2",
    title: "Life raft service",
    everyHours: null,
    nextDueOn: "2027-01-20",
    nextDueHours: null,
    personName: "",
  }),
];
const record = {
  ...writer,
  id: "R1",
  equipmentId: "E1",
  serviceId: "S1",
  title: "Engine oil and filter",
  doneOn: "2026-06-01",
  hours: 985,
  worker: "Marmaris Servis",
  details: "",
  photos: [],
};
const care = (change) => ({
  ...place,
  people,
  places: [],
  equipment: [engine, raft],
  services,
  records: [record],
  ...change,
});
const maintenance = (data, more) =>
  page(
    "maintenance/MaintenancePage",
    { "/api/yachts/Y1/maintenance": data },
    more,
  );

test("the maintenance page begins with what has to be done next", () => {
  const { actions, links } = maintenance(care());
  assert.deepEqual(links, [["M/Y Aurora", "/yachts/Y1"]]);
  assert.deepEqual(actions, [
    "Saatleri gir",
    "Ekipman ekle",
    // Everything that needs somebody, not what is far away.
    "Sıradaki 3",
    "Ekipman 2",
    "Yapılan",
    "Motor yağı ve filtresi Sancak makine · 250 saatte ya da yılda bir · Elif Kaya 5,5 saat geçti",
    "Can salı servisi Can salı · yılda bir 20 Oca 2027",
    "Çinko tutyalar Sancak makine · 6 ayda bir Son tarihi girin",
  ]);
});

test("every machine says how it stands, and leads to its page", () => {
  const { links } = maintenance(care(), {
    language: "en",
    path: "/maintenance?show=equipment",
  });
  assert.deepEqual(links.slice(1), [
    [
      "Sancak makine Volvo Penta D6 · 1,240.5 hours · Engine room 5.5 hours over",
      "/yachts/Y1/maintenance/E1",
    ],
    ["Can salı Safety equipment 20 Jan 2027", "/yachts/Y1/maintenance/E2"],
  ]);
  const done = maintenance(care(), { path: "/maintenance?show=history" });
  assert.deepEqual(done.links.slice(1), [
    [
      "Motor yağı ve filtresi Sancak makine · 985 saat · Marmaris Servis 1 Haz",
      "/yachts/Y1/maintenance/E1",
    ],
  ]);
});

test("a yacht without equipment is told how to begin", () => {
  const { text, actions } = maintenance(
    care({ equipment: [], services: [], records: [] }),
  );
  assert.match(text, /Hiçbir bakımı kaçırmayın/);
  assert.deepEqual(actions, ["Ekipman ekle"]);
  // Without an hour meter there is nothing to read off.
  const quiet = maintenance(care({ equipment: [raft] }));
  assert.ok(!quiet.actions.includes("Saatleri gir"));
});

test("a machine shows its hours, its plan and what was done", () => {
  const machine = (data) =>
    page(
      "maintenance/[equipmentId]/EquipmentPage",
      { "/api/yachts/Y1/maintenance/E1": data },
      { params: { equipmentId: "E1" } },
    );
  const data = {
    ...place,
    people,
    places: [],
    equipment: engine,
    photos: [],
    services: services.slice(0, 2),
    records: [record],
  };
  const { actions, text } = machine(data);
  assert.deepEqual(actions, [
    "Düzenle",
    "1.240,5 saat 20 Ara tarihinde yazıldı Saati gir",
    "Motor yağı ve filtresi 250 saatte ya da yılda bir · Elif Kaya 5,5 saat geçti",
    "Çinko tutyalar 6 ayda bir Son tarihi girin",
    "Bakım planla",
    "Motor yağı ve filtresi 985 saat · Marmaris Servis 1 Haz",
    "Yapılanı yaz",
    "Geçmişi PDF olarak kaydet",
    "Fotoğraf ekle",
  ]);
  assert.match(text, /Seri numarası 2006 Yer Makine dairesi/);
  const still = machine({ ...data, equipment: { ...engine, hours: null } });
  assert.doesNotMatch(still.text, /Saati gir/);
});

const thing = (change) => ({
  ...writer,
  id: "I1",
  name: "Yağ filtresi",
  category: "spares",
  place: "Engine room",
  unit: "piece",
  quantity: 1,
  minimum: 2,
  toBuy: 0,
  partNumber: "3582732",
  supplier: "",
  expiresOn: null,
  details: "",
  equipmentId: "",
  photo: "",
  ...change,
});
const inventory = (items, more) =>
  page(
    "inventory/InventoryPage",
    {
      "/api/yachts/Y1/inventory": {
        ...place,
        items,
        places: [],
        equipment: [],
      },
    },
    more,
  );

test("the stock is counted with one tap, and what is missing stands apart", () => {
  const items = [
    thing(),
    thing({
      id: "I2",
      name: "Maytap",
      category: "safety",
      quantity: 6,
      minimum: null,
      expiresOn: "2020-01-01",
    }),
  ];
  const { actions, text } = inventory(items);
  assert.deepEqual(actions, [
    "Kalem ekle",
    "Yatta olan 2",
    "Alınacak 1",
    "Hepsi",
    "Yedek parça",
    "Güvenlik",
    "Yağ filtresi Makine dairesi · 3582732 1 adet eksik",
    "Yağ filtresi: bir tane al",
    "Yağ filtresi: bir tane ekle",
    "Maytap Makine dairesi · 3582732 Süresi doldu · 1 Oca 2020",
    "Maytap: bir tane al",
    "Maytap: bir tane ekle",
    "PDF olarak kaydet",
  ]);
  assert.match(text, /6 adet/);

  const missing = inventory(items, { path: "/inventory?show=missing" });
  assert.deepEqual(missing.actions.slice(3), [
    "Yağ filtresi Makine dairesi · 3582732 1 adet",
    "Alındı",
    "Listeyi paylaş",
    "PDF olarak kaydet",
  ]);
  const enough = inventory([thing({ minimum: null })], {
    language: "en",
    path: "/inventory?show=missing",
  });
  assert.match(enough.text, /Nothing to buy/);
  assert.match(inventory([]).text, /Yatta neler var\?/);
});

const entry = (change) => ({
  ...writer,
  id: "L1",
  kind: "voyage",
  day: "2026-12-22",
  startsAt: "08:30",
  endsOn: null,
  endsAt: "14:10",
  fromPlace: "Göcek",
  toPlace: "Marmaris",
  distance: 42.5,
  people: 6,
  wind: null,
  windFrom: "",
  sea: null,
  fuel: null,
  water: null,
  drill: "",
  takingPart: [],
  engineHours: [],
  details: "",
  photos: [],
  ...change,
});
const logbook = (change, more) =>
  page(
    "logbook/LogbookPage",
    {
      "/api/yachts/Y1/logbook?month=2026-12": {
        ...place,
        people,
        month: "2026-12",
        firstMonth: "2026-11",
        entries: [],
        machines: [],
        lastDrills: {},
        ...change,
      },
    },
    more,
  );

test("a month of the logbook adds up what is below it", () => {
  const { text, actions } = logbook({
    entries: [
      entry({
        id: "L2",
        kind: "drill",
        drill: "fire",
        day: "2026-12-24",
        takingPart: [{ id: "P1", name: "Elif Kaya" }],
      }),
      entry(),
    ],
    lastDrills: { fire: "2026-12-24" },
  });
  assert.match(
    text,
    /Aralık 2026 seyir 1 gidilen yol 42,5 mil seyirde 5 sa 40 dk/,
  );
  assert.deepEqual(actions, [
    "Kayıt ekle",
    "Önceki ay",
    "Sonraki ay",
    "Yangın tatbikatı 08:30 – 14:10 · 1 kişi katıldı 24 Ara",
    "Göcek → Marmaris 08:30 – 14:10 · 42,5 mil · 5 sa 40 dk 22 Ara",
    "Ayı PDF olarak kaydet",
  ]);
  assert.match(text, /Yatı terk tatbikatı Henüz yok/);
  assert.match(text, /resmî gemi jurnalinin yerine geçmez/);

  assert.match(logbook({}).text, /Bu ay henüz bir kayıt yok/);
  const first = logbook({ firstMonth: null }, { language: "en" });
  assert.match(first.text, /Your logbook begins here/);
  assert.deepEqual(first.actions, ["Add entry"]);
});

test("expenses stand by currency, and the crew is told whose they are", () => {
  const expenses = (change) =>
    page("expenses/ExpensesPage", {
      "/api/yachts/Y1/expenses?month=2026-12": {
        ...place,
        month: "2026-12",
        firstMonth: "2026-12",
        expenses: [
          {
            ...writer,
            id: "X1",
            day: "2026-12-10",
            amount: 1485.5,
            currency: "EUR",
            category: "fuel",
            supplier: "Milta Marina",
            paidWith: "card",
            details: "",
            photos: [],
          },
        ],
        ...change,
      },
    });
  const { text, actions } = expenses();
  assert.match(text, /EUR harcandı €1\.485,50/);
  assert.ok(
    actions.includes(
      "Milta Marina 10 Ara · Yakıt ve yağ · Kart · Elif Kaya €1.485,50",
    ),
  );
  assert.ok(actions.includes("Excel için (CSV)"));
  assert.doesNotMatch(text, /kaptan hepsini görür/);
  assert.match(expenses({ isCaptain: false }).text, /kaptan hepsini görür/);
  assert.match(
    expenses({ firstMonth: null, expenses: [] }).text,
    /Bütün fişler tek yerde/,
  );
});

const marks = (...hours) => {
  const day = [..."0".repeat(48)];
  for (let at = 0; at < hours.length; at += 2) {
    day.fill("1", hours[at] * 2, hours[at + 1] * 2);
  }
  return day.join("");
};
const rest = (change, more) =>
  page(
    "rest/RestPage",
    {
      "/api/yachts/Y1/rest?month=2026-12": {
        ...place,
        month: "2026-12",
        people: [
          {
            profileId: "P1",
            name: "Elif Kaya",
            position: "Deckhand",
            onBoard: true,
            days: [
              {
                day: "2026-12-29",
                work: marks(8, 12),
                note: "",
                changedBy: "",
              },
              {
                day: "2026-12-30",
                work: marks(4, 12, 13, 23),
                note: "Charter",
                changedBy: "Kaan Demir",
              },
            ],
            agreement: null,
          },
        ],
        ...change,
      },
    },
    more,
  );

test("the captain sees who rests too little, the crew its own days", () => {
  const all = rest({});
  assert.deepEqual(all.links.slice(1), [
    [
      "EK Elif Kaya Gemici · 2 gün yazıldı 1 gün yetersiz 28 eksik",
      "/yachts/Y1/rest/P1",
    ],
  ]);
  for (const own of [
    rest({ isCaptain: false }),
    rest({}, { params: { profileId: "P1" } }),
  ]) {
    assert.match(own.text, /çalışma 22 saat/);
    assert.ok(own.actions.includes("Saatleri yaz"));
    assert.ok(
      own.actions.includes(
        "Çar 30 Ara 6 saat 04:00–12:00, 13:00–23:00 Charter yazan: Kaan Demir 24 saat içinde 10 saatten az dinlenme Kesintisiz 6 saatlik dinlenme yok",
      ),
      own.actions.join("\n"),
    );
    assert.ok(own.actions.includes("Per 31 Ara – Yazılmadı"));
    // One day for every day that has come.
    assert.equal(own.actions.filter((day) => / Ara /.test(day)).length, 31);
    assert.ok(own.actions.includes("Saatlerim doğru"));
  }
  assert.match(rest({ people: [] }).text, /Henüz saatini yazacak kimse yok/);
});

test("an agreed month asks for nothing more", () => {
  const [person] = [
    {
      profileId: "P2",
      name: "Mert Ay",
      position: "",
      onBoard: false,
      days: [{ day: "2026-12-29", work: marks(), note: "", changedBy: "" }],
      agreement: {
        confirmedAt: "2026-12-30T09:00:00Z",
        approvedAt: null,
        approvedBy: "",
      },
    },
  ];
  const open = { params: { profileId: "P2" }, language: "en" };
  const waiting = rest({ people: [person] }, open);
  assert.ok(waiting.actions.includes("Approve the month"));
  assert.ok(!waiting.actions.includes("My hours are right"));
  const { agreement } = person;
  const approved = {
    ...agreement,
    approvedAt: "2026-12-31T09:00:00Z",
    approvedBy: "Kaan Demir",
  };
  const done = rest({ people: [{ ...person, agreement: approved }] }, open);
  assert.ok(!done.actions.includes("Approve the month"));
  assert.match(done.text, /Approved by the captain Kaan Demir/);
});

test("the report sums up a month and leads to each part of it", () => {
  const { links, actions } = page("report/ReportPage", {
    "/api/yachts/Y1/report?month=2026-12": {
      ...place,
      month: "2026-12",
      crew: [{ name: "Elif Kaya", position: "" }],
      log: [entry()],
      servicesDone: [],
      servicesDue: [{ id: "S1" }],
      workDone: [],
      workOpen: [],
      expenses: [{ amount: 20, currency: "EUR" }],
    },
  });
  assert.deepEqual(links.slice(1), [
    [
      "Seyirler 1 seyir · 42,5 mil · 5 sa 40 dk",
      "/yachts/Y1/logbook?month=2026-12",
    ],
    ["Bakım 0 bakım yapıldı · 1 bakım yaklaştı", "/yachts/Y1/maintenance"],
    ["Arızalar ve işler 0 iş bitti · 0 iş açık", "/yachts/Y1/work"],
    ["Masraflar €20,00", "/yachts/Y1/expenses?month=2026-12"],
    ["Mürettebat 1 kişi", "/yachts/Y1/crew"],
  ]);
  assert.deepEqual(actions, ["PDF olarak kaydet", "Önceki ay", "Sonraki ay"]);
});
