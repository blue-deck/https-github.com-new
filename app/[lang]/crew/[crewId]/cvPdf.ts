import type { jsPDF } from "jspdf";
import { create as qrCodeOf } from "qrcode";
import { crewCvPath } from "../../../lib/crewCvClient";
import type { CrewCv } from "../../../lib/crewProfile";
import type { Language } from "../../../lib/languages";
import { createPdfDocument } from "../../../lib/pdfFonts";
import { pdfLayout, type PdfBlock, type PdfPart } from "../../../lib/pdfLayout";
import type { PdfTextStyle } from "../../../lib/pdfText";
import { photoInSize } from "../../../lib/photoSizes";
import { saveFile } from "../../../lib/saveFile";
import { absoluteSiteUrl } from "../../../lib/site";
import { cvContent, type CvContent, type CvWork } from "./cvContent";

type Facts = CvContent["details"];

// A4 in points. What is short stands in a column of its own on the right.
const page = { width: 595.28, height: 841.89 };
const margin = 36;
const bottom = page.height - 48;
const sideWidth = 158;
const sidePadding = 22;
const sideLeft = page.width - margin - sideWidth;
const portraitSize = 88;
const workPhoto = { width: 78, height: 58.5 };
const qrCodeSize = 60;

const colors = {
  band: "#052440",
  ink: "#071f3c",
  text: "#33495f",
  muted: "#5a6e84",
  accent: "#086b78",
  line: "#dfe7ee",
  tint: "#f3f7fa",
  tintLine: "#bddfe6",
};
const styles = {
  name: { size: 25, bold: true, color: "#ffffff", leading: 30 },
  longName: { size: 18, bold: true, color: "#ffffff", leading: 22 },
  position: { size: 12, bold: true, color: "#cbd8e6" },
  contact: { size: 9.5, color: "#ffffff", leading: 15 },
  title: { size: 13, bold: true, color: colors.ink, leading: 18 },
  duration: { size: 9.5, bold: true, color: colors.accent },
  workName: { size: 11, bold: true, color: colors.ink },
  workPosition: { size: 9.5, bold: true, color: colors.text },
  text: { size: 9.3, color: colors.text, leading: 14.2 },
  small: { size: 8.8, color: colors.muted },
  strong: { size: 8.8, bold: true, color: colors.ink },
  link: { size: 8.8, color: colors.accent },
  footer: { size: 7.5, color: colors.muted },
} satisfies Record<string, PdfTextStyle>;

/** Makes the CV a PDF and hands it to whoever has opened it. */
export async function saveCvPdf(cv: CrewCv, language: Language) {
  const doc = await cvPdf(cv, language);
  // These have a meaning of their own in the name of a file.
  const name = cv.name.replace(/[\\/:*?"<>|]+/g, " ").trim();
  await saveFile(doc.output("blob"), `${name} CV.pdf`);
}

async function cvPdf(cv: CrewCv, language: Language) {
  const content = cvContent(cv, language);
  const works = content.work.flatMap(({ places }) => places);
  const [doc, logo, portrait, ...photos] = await Promise.all([
    createPdfDocument(),
    pictureOf("/media/bluedeck-logo.webp", 528, 91),
    pictureOf(content.photo, 360, 360),
    ...works.map(({ photo }) => pictureOf(photo, 336, 252)),
  ]);
  const layout = pdfLayout(doc);
  const { space, text, stack, row, list, ruled, marked, withPicture } = layout;

  doc.setProperties({
    title: `${content.name} – ${content.position}`,
    author: content.name,
    creator: "BlueDeck",
  });
  doc.setLanguage(language);

  // The band at the top, as high as what stands in it.
  const right = page.width - margin;
  const wordsLeft = margin + (portrait ? portraitSize + 20 : 0);
  const wordsWidth = right - qrCodeSize - 20 - wordsLeft;
  const long = layout.pen.widthOf(content.name, styles.name) > wordsWidth;
  const words = stack(
    text(content.name, long ? styles.longName : styles.name),
    space(3),
    text(content.position, styles.position),
    space(9),
    list(content.contacts, styles.contact),
  )(wordsWidth);
  const bandTop = 50;
  const inBand = Math.max(words.height, portraitSize);
  const bandHeight = bandTop + inBand + 26;
  doc.setFillColor(colors.band).rect(0, 0, page.width, bandHeight, "F");
  doc.addImage(logo, "JPEG", right - 98, 23, 98, 16.9);
  drawQrCode(
    doc,
    absoluteSiteUrl(crewCvPath(cv.crewId)),
    right - qrCodeSize,
    bandTop + inBand - qrCodeSize,
  );
  if (portrait) {
    drawPortrait(doc, portrait, margin, bandTop + (inBand - portraitSize) / 2);
  }
  words.draw(wordsLeft, bandTop + (inBand - words.height) / 2);

  const title = (name: string, aside = ""): PdfPart =>
    row([name, styles.title], [aside, styles.duration], "left");
  const facts = ({ title: name, items }: Facts): PdfBlock[] =>
    items.length
      ? [
          { gap: 22, leads: true, part: title(name) },
          ...items.map(({ label, value }, index) => ({
            gap: index ? 4 : 6,
            part: ruled(
              colors.line,
              4,
              row([label, styles.small], [value, styles.strong], "right"),
            ),
          })),
        ]
      : [];
  const work = (item: CvWork): PdfPart =>
    stack(
      withPicture(
        photos[works.indexOf(item)],
        workPhoto,
        stack(
          text(item.name, styles.workName),
          text(item.position, styles.workPosition),
          text(item.time, styles.small),
          text(item.details, styles.small),
        ),
      ),
      space(item.duties ? 5 : 0),
      text(item.duties, styles.text),
      ...item.references.map(({ name, role, contacts }) =>
        stack(
          space(8),
          marked(
            colors.tintLine,
            stack(
              text(
                `${item.reference}: ${[name, role].filter(Boolean).join(", ")}`,
                styles.strong,
              ),
              list(contacts, styles.link),
            ),
          ),
        ),
      ),
      item.onRequest
        ? stack(
            space(8),
            marked(colors.tintLine, text(item.onRequest, styles.small)),
          )
        : space(0),
    );

  const side: PdfBlock[] = [
    ...facts(content.details),
    ...facts(content.languages),
    ...content.choices.map(({ label, items }) => ({
      gap: 14,
      part: stack(
        text(label, styles.strong),
        space(2),
        // Each of them stays whole at the end of a line.
        text(
          items.map((item) => item.replace(/ /g, "\u00a0")).join(" · "),
          styles.text,
        ),
      ),
    })),
  ];
  const main: PdfBlock[] = [
    ...(content.about.text
      ? [
          { gap: 0, leads: true, part: title(content.about.title) },
          { gap: 5, part: text(content.about.text, styles.text) },
        ]
      : []),
    ...content.work.flatMap(({ title: name, duration, places }) => [
      { gap: 22, leads: true, part: title(name, duration) },
      ...places.map((item, index) => ({
        gap: index ? 12 : 6,
        part: ruled(colors.line, 10, work(item)),
      })),
    ]),
    ...(content.documents.items.length
      ? [
          { gap: 22, leads: true, part: title(content.documents.title) },
          ...content.documents.items.map(({ name, validity }, index) => ({
            gap: index ? 5 : 7,
            part: ruled(
              colors.line,
              5,
              row([name, styles.strong], [validity, styles.small], "left"),
            ),
          })),
        ]
      : []),
  ];

  // The side column first: it decides how much room is left on each page.
  const place = { first: bandHeight + 24, top: 44, bottom };
  const sidePages = layout.fill(side, {
    ...place,
    column: () => ({ x: sideLeft, width: sideWidth }),
    begin(number) {
      const left = sideLeft - sidePadding;
      const top = number === 1 ? bandHeight : 0;
      doc.setFillColor(colors.tint);
      doc.rect(left, top, page.width - left, page.height - top, "F");
    },
  });
  layout.fill(main, {
    ...place,
    column: (number) => ({
      x: margin,
      width:
        number <= sidePages
          ? sideLeft - sidePadding * 2 - margin
          : page.width - margin * 2,
    }),
  });

  const pages = doc.getNumberOfPages();
  for (let number = 1; number <= pages; number++) {
    doc.setPage(number);
    row(
      [`bluedeck.app · Crew ID ${cv.crewId}`, styles.footer],
      [`${number} / ${pages}`, styles.footer],
      "left",
    )(page.width - margin * 2).draw(margin, page.height - 32);
  }
  return doc;
}

/** The address of the CV as a square to scan or to tap. */
function drawQrCode(doc: jsPDF, address: string, left: number, top: number) {
  const { modules } = qrCodeOf(address, { errorCorrectionLevel: "M" });
  // It needs a white edge around it to be recognised.
  const edge = 5;
  const dot = (qrCodeSize - edge * 2) / modules.size;
  doc.setFillColor("#ffffff");
  doc.roundedRect(left, top, qrCodeSize, qrCodeSize, 5, 5, "F");
  doc.setFillColor(colors.ink);
  modules.data.forEach((dark, index) => {
    if (!dark) return;
    const x = left + edge + (index % modules.size) * dot;
    const y = top + edge + Math.floor(index / modules.size) * dot;
    // A little too large, so that no light shines between two of them.
    doc.rect(x, y, dot + 0.05, dot + 0.05, "F");
  });
  doc.link(left, top, qrCodeSize, qrCodeSize, { url: address });
}

function drawPortrait(doc: jsPDF, picture: string, left: number, top: number) {
  const radius = portraitSize / 2;
  doc.setFillColor("#ffffff");
  doc.circle(left + radius, top + radius, radius + 1.8, "F");
  doc.saveGraphicsState();
  doc.circle(left + radius, top + radius, radius, null);
  doc.clip().discardPath();
  doc.addImage(picture, "JPEG", left, top, portraitSize, portraitSize);
  doc.restoreGraphicsState();
}

/**
 * A picture for the PDF, cut to this many pixels. A photo that no longer
 * exists is left out; without a connection there is no PDF.
 */
async function pictureOf(link: string, width: number, height: number) {
  if (!link) return "";
  const response = await fetch(photoInSize(link, "medium"));
  if (response.status === 404) return "";
  if (!response.ok) throw new Error(`Photo for the CV: ${response.status}`);
  const photo = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const surface = canvas.getContext("2d");
  if (!surface) throw new Error("This browser cannot draw pictures.");
  // What is transparent, as around the logo, shows the band behind it.
  surface.fillStyle = colors.band;
  surface.fillRect(0, 0, width, height);
  surface.imageSmoothingQuality = "high";
  const scale = Math.max(width / photo.width, height / photo.height);
  const wide = photo.width * scale;
  const high = photo.height * scale;
  surface.drawImage(photo, (width - wide) / 2, (height - high) / 2, wide, high);
  photo.close();
  return canvas.toDataURL("image/jpeg", 0.9);
}
