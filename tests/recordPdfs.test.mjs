import assert from "node:assert/strict";
import test from "node:test";
import { expectTexts, pdfPage } from "./helpers/pdf.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const yacht = { id: "Y1", name: "M/Y Işıl" };
const writer = { createdBy: "Elif Şahin", createdAt: "2026-12-01T08:00:00Z" };

/** Nothing may leave the page, whatever somebody has written. */
function staysInside({ ends, width }) {
  for (const { text, right } of ends) {
    assert.ok(right <= width - 30, `"${text}" leaves the page`);
  }
}

test("a month of rest fits on one page, in both languages of the port", async (t) => {
  const { daysOfMonth } = loadModule("app/lib/restHours.ts");
  const usual = `${"0".repeat(16)}${"1".repeat(18)}${"0".repeat(14)}`;
  const person = {
    name: "Elif Şahin",
    position: "Bosun",
    days: daysOfMonth("2026-01").map((day, index) => ({
      day,
      work: index === 9 ? "1".repeat(48) : usual,
      note: index === 9 ? "Gece seyri" : "",
      changedBy: "",
    })),
    agreement: {
      confirmedAt: "2026-02-01T08:00:00Z",
      approvedAt: null,
      approvedBy: "",
    },
  };
  const page = await pdfPage(
    t,
    ({ downloadRestPdf }) =>
      downloadRestPdf({ yacht, month: "2026-01" }, person, "tr"),
    "app/lib/restPdf.ts",
  );
  assert.equal(page.pages, 1);
  assert.equal(
    page.fileName,
    "M Y Işıl Elif Şahin dinlenme saatleri 2026-01.pdf",
  );
  expectTexts(page.text, [
    "Çalışma ve dinlenme saatleri kaydı · M/Y Işıl",
    "Lostromo · Ocak 2026 · Record of hours of work and rest",
    "15 saat",
    "105 saat",
    "Gece seyri",
    "24 saat içinde 10 saatten az dinlenme",
    "Çalışan / Seafarer",
    "BlueDeck’te onaylandı / Confirmed on BlueDeck",
    "Tarih ve imza / Date and signature",
    "Maritime Labour Convention, 2006",
  ]);
  staysInside(page);

  const english = await pdfPage(
    t,
    ({ downloadRestPdf }) =>
      downloadRestPdf({ yacht, month: "2026-01" }, person, "en"),
    "app/lib/restPdf.ts",
  );
  assert.doesNotMatch(english.text, /Çalışan|İmza/i);
});

test("the owner gets the sums of a month and every expense", async (t) => {
  const expense = (change) => ({
    ...writer,
    id: "X",
    day: "2026-12-10",
    amount: 100,
    currency: "EUR",
    category: "fuel",
    supplier: "Milta Marina",
    paidWith: "card",
    details: "",
    photos: [],
    ...change,
  });
  const expenses = [
    expense({
      day: "2026-12-12",
      supplier: "",
      category: "crew",
      currency: "TRY",
    }),
    expense({ amount: 20.5, details: '=2+2; "yağ"' }),
    expense(),
  ];
  const path = "app/lib/expenseFiles.ts";
  const page = await pdfPage(
    t,
    ({ downloadExpensesPdf }) =>
      downloadExpensesPdf({ yacht, month: "2026-12", expenses }, "tr"),
    path,
  );
  expectTexts(page.text, [
    "Aralık 2026 · €120,50 + ₺100,00",
    "Yakıt ve yağ €120,50",
    "Toplam €120,50 + ₺100,00",
    "Milta Marina",
    "Fiş",
    "yok",
  ]);
  staysInside(page);

  let sheet;
  const { downloadExpensesSheet } = loadModule(path, {
    "app/lib/saveFile.ts": { saveFile: (file) => (sheet = file) },
  });
  await downloadExpensesSheet(
    { yacht, month: "2026-12", expenses: [expenses[1]] },
    "tr",
  );
  assert.equal(
    // Without the mark that tells Excel about the letters.
    (await sheet.text()).replace("\ufeff", ""),
    [
      '"Tarih";"Ne için";"Nereden";"Tutar";"Para birimi";"Ödeme";"Yazan";"Notlar"',
      // What begins like a formula stays a text.
      `"2026-12-10";"Yakıt ve yağ";"Milta Marina";"20,5";"EUR";"Kart";"Elif Şahin";"'=2+2; ""yağ"""`,
      "",
    ].join("\r\n"),
  );
});

test("the logbook of a month begins with its first day", async (t) => {
  const entry = (change) => ({
    ...writer,
    kind: "voyage",
    day: "2026-12-22",
    startsAt: "08:30",
    endsOn: null,
    endsAt: "14:10",
    fromPlace: "Göcek",
    toPlace: "Marmaris",
    distance: 42.5,
    people: 6,
    wind: 4,
    windFrom: "NW",
    sea: null,
    fuel: null,
    water: null,
    takingPart: [],
    engineHours: [{ id: "E1", name: "Sancak makine", hours: 1240 }],
    details: "Sorunsuz ".repeat(60),
    ...change,
  });
  const page = await pdfPage(
    t,
    ({ downloadLogPdf }) =>
      downloadLogPdf(
        {
          yacht,
          month: "2026-12",
          entries: [
            entry(),
            entry({
              kind: "note",
              day: "2026-12-02",
              details: "Elektrik kesildi",
              engineHours: [],
            }),
          ],
        },
        "tr",
      ),
    "app/lib/logPdf.ts",
  );
  expectTexts(page.text, [
    "Aralık 2026 · 42,5 mil · 5 sa 40 dk",
    "Göcek – Marmaris",
    "Sancak makine: 1.240 saat",
    "resmî gemi jurnalinin yerine geçmez",
  ]);
  assert.ok(page.text.indexOf("Elektrik kesildi") < page.text.indexOf("Göcek"));
  staysInside(page);
});

test("the history of a machine and the stock are on paper as on the page", async (t) => {
  const equipment = {
    kind: "engine",
    name: "Sancak makine",
    maker: "Volvo Penta",
    model: "D6",
    serialNumber: "2006",
    place: "Engine room",
    hours: 1240.5,
  };
  const service = {
    title: "Engine oil and filter",
    everyMonths: 12,
    everyHours: 250,
    lastDoneOn: "2026-06-01",
    lastDoneHours: 985,
    nextDueOn: "2027-06-01",
    nextDueHours: 1235,
  };
  const record = {
    ...writer,
    title: "Engine oil and filter",
    doneOn: "2026-06-01",
    hours: 985,
    worker: "",
    details: "Filtre temizdi",
  };
  const care = await pdfPage(
    t,
    ({ downloadCarePdf }) =>
      downloadCarePdf(
        { yacht, equipment, services: [service], records: [record] },
        "tr",
      ),
    "app/lib/carePdf.ts",
  );
  expectTexts(care.text, [
    "Ana makine · Volvo Penta D6 · S/N 2006 · Makine dairesi · 1.240,5 saat",
    "Motor yağı ve filtresi 250 saatte ya da yılda bir",
    "1 Haz 2027 1.235 saat",
    "Filtre temizdi",
    "Elif Şahin",
  ]);
  staysInside(care);

  const item = {
    name: "Yağ filtresi",
    category: "spares",
    place: "Engine room",
    unit: "piece",
    quantity: 1,
    minimum: 3,
    toBuy: 0,
    partNumber: "3582732",
    supplier: "Marmaris Marin",
    expiresOn: null,
  };
  const stock = (missing) =>
    pdfPage(
      t,
      ({ downloadStockPdf }) =>
        downloadStockPdf(yacht.name, [item], missing, "tr"),
      "app/lib/stockPdf.ts",
    );
  expectTexts((await stock(false)).text, ["Envanter", "Yedek parça", "3 adet"]);
  const list = await stock(true);
  expectTexts(list.text, ["Alınacaklar", "2 adet", "Marmaris Marin"]);
  assert.equal(list.fileName, "M Y Işıl Alınacaklar.pdf");
});

test("the owner reads a whole month in one report", async (t) => {
  const report = {
    yacht,
    month: "2026-12",
    crew: [{ name: "Elif Şahin", position: "Bosun" }],
    log: [],
    servicesDone: [
      {
        title: "Zinc anodes",
        equipment: "Sancak makine",
        doneOn: "2026-12-03",
        hours: null,
        worker: "Marmaris Servis",
        details: "",
      },
    ],
    servicesDue: [
      {
        id: "S1",
        title: "Life raft service",
        equipmentId: "E1",
        equipmentName: "Can salı",
        equipmentKind: "safety",
        hours: null,
        everyHours: null,
        nextDueOn: "2020-01-20",
        nextDueHours: null,
      },
    ],
    workDone: [],
    workOpen: [
      {
        title: "Sintine pompası damlatıyor",
        kind: "defect",
        priority: "urgent",
        status: "waiting",
        place: "Engine room",
        personName: "",
        dueDate: null,
        createdAt: "2026-12-05T10:00:00Z",
        doneAt: null,
      },
    ],
    expenses: [
      { amount: 20.5, currency: "EUR", category: "fuel", day: "2026-12-05" },
    ],
  };
  const page = await pdfPage(
    t,
    ({ downloadReportPdf }) => downloadReportPdf(report, "tr"),
    "app/lib/reportPdf.ts",
  );
  expectTexts(page.text, [
    "Aralık 2026 · €20,50",
    "Seyirler Bu ay kayıt yok.",
    "Çinko tutyalar Sancak makine Marmaris Servis",
    "Can salı servisi Can salı Gecikti",
    "Arıza · Acil",
    "Bekliyor",
    "Yakıt ve yağ €20,50",
    "Elif Şahin Lostromo",
  ]);
  // What there is nothing of is only named where somebody would miss it.
  assert.doesNotMatch(page.text, /Seyir defterindeki diğer/);
  staysInside(page);
});
