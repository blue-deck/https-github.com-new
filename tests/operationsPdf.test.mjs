import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { jsPDF } from "jspdf";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

test("checklist PDFs keep Turkish letters readable", async (context) => {
  context.mock.method(globalThis, "fetch", async (source) => {
    if (!String(source).startsWith("/fonts/")) {
      return new Response(null, { status: 404 });
    }
    return new Response(
      await readFile(new URL(`../public${source}`, import.meta.url)),
    );
  });
  let saved = null;
  function CapturedPdf(...options) {
    const document = new jsPDF(...options);
    document.save = () => {
      saved = document.output("arraybuffer");
    };
    return document;
  }

  const { downloadChecklistPdfDocument } = loadModule(
    "app/lib/operationsPdf.ts",
    { jspdf: { jsPDF: CapturedPdf } },
  );
  await downloadChecklistPdfDocument(
    [
      {
        title: "Güverte öğle listesi",
        assignedCrew: "Işıl Şahin Çağrı Öztürk",
        status: "Completed",
        tasks: [
          {
            title: "Tik güverteyi yıka, ışıkları söndür",
            completed: true,
            completedBy: "Işıl Şahin",
          },
        ],
      },
    ],
    { fileName: "test.pdf", title: "Checklist", subtitle: "Record" },
  );

  assert.ok(saved, "the PDF must be saved");
  const pdf = await getDocument({ data: new Uint8Array(saved), verbosity: 0 })
    .promise;
  const content = await (await pdf.getPage(1)).getTextContent();
  const text = content.items.map((item) => item.str).join(" ");
  for (const expected of [
    "Güverte öğle listesi",
    "Işıl Şahin Çağrı Öztürk",
    "ışıkları söndür",
  ]) {
    assert.ok(text.includes(expected), `${expected} missing from: ${text}`);
  }
});
