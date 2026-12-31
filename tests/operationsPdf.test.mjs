import assert from "node:assert/strict";
import test from "node:test";
import { expectTexts, pdfPage } from "./helpers/pdf.mjs";

/** Runs one of the PDF functions and returns the text of its first page. */
async function pdfText(context, create, path = "app/lib/operationsPdf.ts") {
  return (await pdfPage(context, create, path)).text;
}

const checklist = {
  title: "Güverte öğle listesi",
  assignedCrew: "Işıl Şahin Çağrı Öztürk",
  captainNote: "Önce iskele tarafı",
  tasks: [
    {
      title: "Tik güverteyi yıka, ışıkları söndür",
      completed: true,
      completedBy: "Işıl Şahin",
    },
  ],
};

test("checklist PDFs keep Turkish letters readable", async (context) => {
  const text = await pdfText(context, ({ downloadChecklistPdfDocument }) =>
    downloadChecklistPdfDocument([checklist], {
      fileName: "test.pdf",
      title: "Kontrol listesi",
      subtitle: "Kayıt",
      language: "tr",
    }),
  );
  expectTexts(text, [
    "Güverte öğle listesi",
    "Işıl Şahin Çağrı Öztürk",
    "ışıkları söndür",
    "Önce iskele tarafı",
    "YAT OPERASYON KAYDI",
    "Mürettebat",
    "YAPILDI",
    "Sayfa 1 / 1",
  ]);
});

test("checklist PDFs follow the language of the member", async (context) => {
  const text = await pdfText(context, ({ downloadChecklistPdfDocument }) =>
    downloadChecklistPdfDocument([checklist], {
      fileName: "test.pdf",
      title: "Checklist",
      subtitle: "Record",
      language: "en",
    }),
  );
  expectTexts(text, ["YACHT OPERATIONS RECORD", "DONE", "Page 1 of 1"]);
  assert.doesNotMatch(text, /YAPILDI|Sayfa/);
});

test("the yacht log PDF lists what happened with its dates", async (context) => {
  const text = await pdfText(context, ({ downloadYachtLogPdfDocument }) =>
    downloadYachtLogPdfDocument(
      [
        {
          title: "Yata katıldı",
          detail: "M/Y Deniz Yıldızı · Gemici",
          date: "2026-12-05",
        },
      ],
      { fileName: "log.pdf", crewName: "Elif Şahin", language: "tr" },
    ),
  );
  expectTexts(text, [
    "Yata katıldı",
    "M/Y Deniz Yıldızı · Gemici",
    "05/12/2026",
    "Elif Şahin",
    "Yatlardaki çalışmalar",
  ]);
});

/** A checklist the way the pages know it. */
function record(values) {
  return {
    title: "Güverte kontrolü",
    yachtName: "M/Y Deniz Yıldızı",
    department: "Deck",
    assigneeName: "Elif Şahin",
    senderName: "Kaan Demir",
    frequency: "one-time",
    createdAt: "2026-12-05T08:00:00Z",
    completedAt: "2026-12-06T16:00:00Z",
    dueDate: null,
    captainNote: "",
    tasks: [],
    ...values,
  };
}

test("the PDF of a month names the month and the yacht of every checklist", async (context) => {
  const both = [record(), record({ title: "Tender", yachtName: "S/Y Poyraz" })];
  const save = (list, month) => (pdf) => pdf.downloadChecklistsPdf(list, "tr", month);
  const path = "app/lib/checklistPdf.ts";

  const page = await pdfPage(context, save(both, "2026-12"), path);
  expectTexts(page.text, ["Kontrol listeleri · Aralık 2026", "M/Y Deniz Yıldızı, S/Y Poyraz"]);
  assert.equal(page.text.split("S/Y Poyraz").length, 3, "heading and its own checklist");
  assert.equal(page.fileName, "bluedeck-kontrol-listeleri-2026-12.pdf");

  const single = await pdfPage(context, save([record()]), path);
  assert.match(single.fileName, /^m-y-deniz-yildizi-guverte-kontrolu-\d{4}-\d\d-\d\d\.pdf$/);
  assert.equal(single.text.split("M/Y Deniz Yıldızı").length, 2, "the yacht is named once");
});

test("long names stay inside the page of a PDF", async (context) => {
  const long = "Çok uzun bir isim taşıyan haftalık güverte ve iç mekân kontrol listesi ".repeat(3).trim();
  const page = await pdfPage(
    context,
    (pdf) =>
      pdf.downloadChecklistsPdf(
        [
          record({ title: long, yachtName: long, assigneeName: long, senderName: long }),
          record({ yachtName: "S/Y Poyraz" }),
        ],
        "tr",
        "2026-12",
      ),
    "app/lib/checklistPdf.ts",
  );
  for (const { text, right } of page.ends) {
    assert.ok(right <= page.width, `"${text}" leaves the page`);
  }
});
