import type { Language } from "./languages";
import { createPdfDocument } from "./pdfFonts";
import { pdfLayout, type PdfBlock, type PdfPart } from "./pdfLayout";
import { pictureOf } from "./pdfPictures";
import type { PdfTextStyle } from "./pdfText";
import { saveFile } from "./saveFile";

export const recordColors = {
  band: "#052440",
  ink: "#071f3c",
  text: "#33495f",
  muted: "#5a6e84",
  accent: "#086b78",
  danger: "#a3283a",
  line: "#dfe7ee",
};

export const recordStyles = {
  kind: { size: 9.5, bold: true, color: "#9fd6e4", leading: 15 },
  name: { size: 21, bold: true, color: "#ffffff", leading: 27 },
  about: { size: 9.5, color: "#cbd8e6", leading: 15 },
  heading: { size: 13, bold: true, color: recordColors.ink, leading: 18 },
  strong: { size: 9.6, bold: true, color: recordColors.ink, leading: 14 },
  text: { size: 9.2, color: recordColors.text, leading: 13.6 },
  small: { size: 8.4, color: recordColors.muted, leading: 12.4 },
  alarm: { size: 8.6, bold: true, color: recordColors.danger, leading: 12.6 },
  label: { size: 7.6, bold: true, color: recordColors.muted, leading: 12 },
  footer: { size: 7.5, color: recordColors.muted },
} satisfies Record<string, PdfTextStyle>;

export type PdfTools = ReturnType<typeof pdfLayout>;

/** A column of a table; the wider ones have a larger share. */
export type PdfColumn = { label: string; share: number };

/**
 * A record of a yacht as a PDF to keep, to print or to hand on: a band with
 * the yacht at the top, and whatever `blocks` draws below it.
 */
export async function saveRecordPdf({
  kind,
  name,
  about,
  file,
  language,
  orientation = "portrait",
  blocks,
}: {
  /** What it is, such as "Defects and work". */
  kind: string;
  /** Whose it is: the yacht. */
  name: string;
  /** The day, how many entries, or whatever else belongs to the title. */
  about: string;
  /** The name of the file without its ending. */
  file: string;
  language: Language;
  orientation?: "portrait" | "landscape";
  blocks: (tools: PdfTools) => PdfBlock[];
}) {
  const [doc, logo] = await Promise.all([
    createPdfDocument(orientation),
    pictureOf("/media/bluedeck-logo.webp", 528, 91),
  ]);
  const wide = doc.internal.pageSize.getWidth();
  const high = doc.internal.pageSize.getHeight();
  const margin = 36;
  const width = wide - margin * 2;
  const tools = pdfLayout(doc);
  const { stack, text, row } = tools;
  doc.setProperties({ title: `${kind} – ${name}`, creator: "BlueDeck" });
  doc.setLanguage(language);

  const words = stack(
    text(kind, recordStyles.kind),
    text(name, recordStyles.name),
    text(about, recordStyles.about),
  )(width - 130);
  const band = words.height + 48;
  doc.setFillColor(recordColors.band).rect(0, 0, wide, band, "F");
  if (logo) doc.addImage(logo, "JPEG", wide - margin - 98, 27, 98, 16.9);
  words.draw(margin, 24);

  tools.fill(blocks(tools), {
    first: band + 22,
    top: 40,
    bottom: high - 48,
    column: () => ({ x: margin, width }),
  });

  const pages = doc.getNumberOfPages();
  for (let number = 1; number <= pages; number++) {
    doc.setPage(number);
    row(
      [`bluedeck.app · ${kind} · ${name}`, recordStyles.footer],
      [`${number} / ${pages}`, recordStyles.footer],
      "left",
    )(width).draw(margin, high - 32);
  }
  // These have a meaning of their own in the name of a file.
  const safe = file.replace(/[\\/:*?"<>|]+/g, " ").trim();
  await saveFile(doc.output("blob"), `${safe}.pdf`);
}

/** The rows of a table below its labels, each of them on one page. */
export function tableBlocks(
  { beside, ruled, space, stack, text }: PdfTools,
  columns: readonly PdfColumn[],
  rows: ReadonlyArray<ReadonlyArray<PdfPart | string>>,
): PdfBlock[] {
  return [
    {
      gap: 0,
      leads: true,
      part: beside(
        columns.map(({ label, share }) => ({
          share,
          part: text(label, recordStyles.label),
        })),
      ),
    },
    ...rows.map((cells, index) => ({
      gap: index ? 6 : 3,
      part: ruled(
        recordColors.line,
        6,
        stack(
          beside(
            cells.map((cell, column) => ({
              share: columns[column].share,
              part:
                typeof cell === "string" ? text(cell, recordStyles.text) : cell,
            })),
          ),
          space(0),
        ),
      ),
    })),
  ];
}
