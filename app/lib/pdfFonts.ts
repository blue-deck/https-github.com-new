import type { jsPDF } from "jspdf";

// The built-in PDF fonts have no Turkish letters, so every BlueDeck PDF embeds
// the same Noto Sans pair.
export const pdfFontFamily = "NotoSans";

let fontDataPromise: Promise<[string, string]> | undefined;

async function loadFont(source: string): Promise<string> {
  const response = await fetch(source, { cache: "force-cache" });
  if (!response.ok) throw new Error("PDF fonts could not be loaded. Please try again.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export function loadPdfFonts(): Promise<[string, string]> {
  if (!fontDataPromise) {
    fontDataPromise = Promise.all([
      loadFont("/fonts/NotoSans-Regular.ttf"),
      loadFont("/fonts/NotoSans-Bold.ttf"),
    ]).catch((error: unknown) => {
      fontDataPromise = undefined;
      throw error;
    });
  }
  return fontDataPromise;
}

export function registerPdfFonts(doc: jsPDF, fonts: [string, string]) {
  doc.addFileToVFS("NotoSans-Regular.ttf", fonts[0]);
  doc.addFont("NotoSans-Regular.ttf", pdfFontFamily, "normal");
  doc.addFileToVFS("NotoSans-Bold.ttf", fonts[1]);
  doc.addFont("NotoSans-Bold.ttf", pdfFontFamily, "bold");
}

/** An A4 document in points with the shared fonts ready to use. */
export async function createPdfDocument(
  orientation: "portrait" | "landscape" = "portrait",
): Promise<jsPDF> {
  const [{ jsPDF: PdfDocument }, fonts] = await Promise.all([
    import("jspdf"),
    loadPdfFonts(),
  ]);
  const doc = new PdfDocument({
    unit: "pt",
    format: "a4",
    orientation,
    compress: true,
    putOnlyUsedFonts: true,
  });
  registerPdfFonts(doc, fonts);
  doc.setFont(pdfFontFamily, "normal");
  return doc;
}
