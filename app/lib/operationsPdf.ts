import type { Language } from "./i18n";
import { createPdfDocument, pdfFontFamily } from "./pdfFonts";
import { saveFile } from "./saveFile";

const labels = {
  en: {
    record: "YACHT OPERATIONS RECORD",
    source: "Created with BlueDeck",
    records: (count: number) => `${count} CHECKLIST${count === 1 ? "" : "S"}`,
    checklist: "Checklist",
    yacht: "Yacht",
    crew: "Crew",
    sentBy: "Sent by",
    department: "Department",
    assigned: "Created",
    due: "Due",
    progress: "Progress",
    completed: "Completed",
    repeats: "Repeats",
    captainNote: "CAPTAIN’S NOTE",
    tasks: "TASKS",
    done: "DONE",
    open: "OPEN",
    before: "Reference",
    after: "Proof",
    footer: "Checklist record from BlueDeck.",
    activity: "CREW ACTIVITY",
    log: "Yacht log",
    entries: (count: number) => `${count} ${count === 1 ? "entry" : "entries"}`,
    entry: "Entry",
    logFooter: "Activity log from BlueDeck My Deck.",
    page: (page: number, total: number) => `Page ${page} of ${total}`,
  },
  tr: {
    record: "YAT OPERASYON KAYDI",
    source: "BlueDeck ile oluşturuldu",
    records: (count: number) => `${count} KONTROL LİSTESİ`,
    checklist: "Kontrol listesi",
    yacht: "Yat",
    crew: "Mürettebat",
    sentBy: "Gönderen",
    department: "Bölüm",
    assigned: "Oluşturma",
    due: "Son gün",
    progress: "İlerleme",
    completed: "Tamamlanma",
    repeats: "Tekrar",
    captainNote: "KAPTANIN NOTU",
    tasks: "GÖREVLER",
    done: "YAPILDI",
    open: "AÇIK",
    before: "Örnek",
    after: "Kanıt",
    footer: "BlueDeck kontrol listesi kaydı.",
    activity: "MÜRETTEBAT KAYDI",
    log: "Yat günlüğü",
    entries: (count: number) => `${count} kayıt`,
    entry: "Kayıt",
    logFooter: "BlueDeck My Deck çalışma günlüğü.",
    page: (page: number, total: number) => `Sayfa ${page} / ${total}`,
  },
} as const;

export type ChecklistPdfTask = {
  title: string;
  completed: boolean;
  completedBy?: string;
  completedAt?: string;
  beforePhoto?: string;
  afterPhoto?: string;
};

export type ChecklistPdfRecord = {
  title: string;
  yachtName?: string;
  assignedCrew?: string;
  sender?: string;
  department?: string;
  checklistType?: string;
  frequency?: string;
  createdAt?: string;
  completedAt?: string;
  dueDate?: string;
  captainNote?: string;
  tasks: ChecklistPdfTask[];
};

export type YachtLogPdfEvent = {
  title: string;
  detail?: string;
  type?: string;
  date?: string;
};

type ChecklistPdfOptions = {
  fileName: string;
  title: string;
  subtitle: string;
  language: Language;
};

type YachtLogPdfOptions = {
  fileName: string;
  crewName?: string;
  yachtName?: string;
  language: Language;
};

type PdfImage = {
  dataUrl: string;
  width: number;
  height: number;
  format: "PNG" | "JPEG";
};

const logoSource = "/bluedeck-logo-wide-premium-transparent.png";

export async function downloadChecklistPdfDocument(
  records: ChecklistPdfRecord[],
  options: ChecklistPdfOptions
) {
  const t = labels[options.language];
  const doc = await createPdfDocument();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const logo = await loadPdfImage(logoSource, 1200);
  let y = 0;

  const drawPageHeader = () => {
    doc.setFillColor(7, 22, 49);
    doc.rect(0, 0, pageWidth, 86, "F");

    if (logo) {
      drawContainedImage(doc, logo, margin, 23, 154, 36);
    } else {
      doc.setFont(pdfFontFamily, "bold");
      doc.setFontSize(18);
      doc.setTextColor(255, 255, 255);
      doc.text("BLUEDECK", margin, 49);
    }

    doc.setFont(pdfFontFamily, "bold");
    doc.setFontSize(8);
    doc.setTextColor(151, 224, 239);
    doc.text(t.record, pageWidth - margin, 37, { align: "right" });
    doc.setFont(pdfFontFamily, "normal");
    doc.setTextColor(220, 235, 241);
    doc.text(t.source, pageWidth - margin, 53, { align: "right" });
    y = 112;
  };

  const addPage = () => {
    doc.addPage();
    drawPageHeader();
  };

  const ensureSpace = (height: number) => {
    if (y + height <= pageHeight - 66) return;
    addPage();
  };

  const writeWrapped = (
    text: string,
    x: number,
    maxWidth: number,
    lineHeight = 12
  ) => {
    const lines = doc.splitTextToSize(text || "-", maxWidth) as string[];
    lines.forEach((line) => {
      ensureSpace(lineHeight + 3);
      doc.text(line, x, y);
      y += lineHeight;
    });
  };

  const addProofPhotos = async (task: ChecklistPdfTask) => {
    const sources = [
      { label: t.before as string, url: task.beforePhoto || "" },
      { label: t.after as string, url: task.afterPhoto || "" },
    ].filter((item) => item.url);

    if (sources.length === 0) return;

    const images: Array<{ label: string; image: PdfImage }> = [];
    for (const source of sources) {
      const image = await loadPdfImage(source.url, 760);
      if (image) images.push({ label: source.label, image });
    }

    if (images.length === 0) return;

    const cardWidth = 116;
    const cardHeight = 96;
    const gap = 10;
    ensureSpace(cardHeight + 12);

    images.forEach(({ label, image }, index) => {
      const x = margin + 14 + index * (cardWidth + gap);
      doc.setDrawColor(204, 222, 230);
      doc.setFillColor(247, 251, 252);
      doc.roundedRect(x, y, cardWidth, cardHeight, 7, 7, "FD");
      doc.setFont(pdfFontFamily, "bold");
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(label, x + 7, y + 12);
      drawContainedImage(doc, image, x + 7, y + 18, cardWidth - 14, cardHeight - 25);
    });

    y += cardHeight + 12;
  };

  drawPageHeader();

  // Long names take more lines, and the frame around them grows.
  const headingWidth = contentWidth - 170;
  doc.setFont(pdfFontFamily, "bold");
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(options.title, headingWidth) as string[];
  doc.setFont(pdfFontFamily, "normal");
  doc.setFontSize(9);
  const subtitleLines = doc.splitTextToSize(options.subtitle, headingWidth) as string[];
  const subtitleTop = y + 48 + (titleLines.length - 1) * 21;
  const headingHeight = subtitleTop - y + 22 + (subtitleLines.length - 1) * 11;
  doc.setDrawColor(121, 211, 226);
  doc.setFillColor(244, 251, 253);
  doc.roundedRect(margin, y, contentWidth, headingHeight, 12, 12, "FD");
  doc.setTextColor(71, 91, 117);
  doc.text(subtitleLines, margin + 18, subtitleTop);
  doc.setTextColor(7, 22, 49);
  doc.setFont(pdfFontFamily, "bold");
  doc.setFontSize(18);
  doc.text(titleLines, margin + 18, y + 28);
  doc.setFontSize(9);
  doc.setTextColor(14, 116, 144);
  doc.text(t.records(records.length), pageWidth - margin - 18, y + headingHeight / 2 + 4, { align: "right" });
  y += headingHeight + 22;

  for (const [recordIndex, record] of records.entries()) {
    const completedTasks = record.tasks.filter((task) => task.completed).length;
    const progress = record.tasks.length
      ? Math.round((completedTasks / record.tasks.length) * 100)
      : 0;

    const rightX = pageWidth - margin - 210;
    doc.setFont(pdfFontFamily, "normal");
    doc.setFontSize(8.4);
    const inLines = (details: Array<string | false | undefined>, width: number) =>
      details.flatMap((detail) =>
        detail ? (doc.splitTextToSize(detail, width) as string[]) : []
      );
    const leftDetails = inLines([
      record.yachtName && `${t.yacht}: ${record.yachtName}`,
      record.assignedCrew && `${t.crew}: ${record.assignedCrew}`,
      record.sender && `${t.sentBy}: ${record.sender}`,
      record.department && `${t.department}: ${record.department}`,
      `${t.assigned}: ${formatPdfDate(record.createdAt)}`,
    ], rightX - margin - 26);
    const rightDetails = inLines([
      `${t.progress}: ${completedTasks}/${record.tasks.length} (${progress}%)`,
      record.completedAt && `${t.completed}: ${formatPdfDate(record.completedAt)}`,
      record.dueDate && `${t.due}: ${formatPdfDay(record.dueDate)}`,
      record.frequency && `${t.repeats}: ${record.frequency}`,
    ], 196);

    doc.setFont(pdfFontFamily, "bold");
    doc.setFontSize(12);
    const nameLines = doc.splitTextToSize(
      `${recordIndex + 1}. ${record.title || t.checklist}`,
      contentWidth - 28
    ) as string[];
    const detailsTop = 39 + (nameLines.length - 1) * 14;
    const recordHeight =
      detailsTop + 3 + Math.max(leftDetails.length, rightDetails.length) * 14;
    ensureSpace(recordHeight + 28);
    doc.setDrawColor(204, 222, 230);
    doc.setFillColor(248, 252, 253);
    doc.roundedRect(margin, y, contentWidth, recordHeight, 10, 10, "FD");
    doc.setTextColor(7, 22, 49);
    doc.text(nameLines, margin + 14, y + 21);

    doc.setFont(pdfFontFamily, "normal");
    doc.setFontSize(8.4);
    doc.setTextColor(71, 85, 105);
    leftDetails.forEach((detail, index) => doc.text(detail, margin + 14, y + detailsTop + index * 14));
    rightDetails.forEach((detail, index) => doc.text(detail, rightX, y + detailsTop + index * 14));
    y += recordHeight + 18;

    if (record.captainNote) {
      ensureSpace(50);
      doc.setFont(pdfFontFamily, "bold");
      doc.setFontSize(8);
      doc.setTextColor(147, 93, 15);
      doc.text(t.captainNote, margin + 8, y);
      y += 13;
      doc.setFont(pdfFontFamily, "normal");
      doc.setTextColor(71, 85, 105);
      writeWrapped(record.captainNote, margin + 8, contentWidth - 16, 12);
      y += 6;
    }

    doc.setFont(pdfFontFamily, "bold");
    doc.setFontSize(8);
    doc.setTextColor(14, 116, 144);
    doc.text(t.tasks, margin, y);
    y += 13;

    for (const [taskIndex, task] of record.tasks.entries()) {
      const taskLines = doc.splitTextToSize(
        `${taskIndex + 1}. ${task.title || "-"}`,
        contentWidth - 112
      ) as string[];
      const taskHeight = Math.max(44, taskLines.length * 12 + 24);
      ensureSpace(taskHeight + (task.beforePhoto || task.afterPhoto ? 116 : 8));

      doc.setDrawColor(task.completed ? 177 : 218, task.completed ? 231 : 229, task.completed ? 205 : 238);
      doc.setFillColor(task.completed ? 239 : 250, task.completed ? 252 : 252, task.completed ? 246 : 253);
      doc.roundedRect(margin, y, contentWidth, taskHeight, 8, 8, "FD");
      doc.setTextColor(7, 22, 49);
      doc.setFont(pdfFontFamily, "bold");
      doc.setFontSize(9);
      doc.text(taskLines, margin + 12, y + 18);
      doc.setTextColor(task.completed ? 5 : 100, task.completed ? 130 : 116, task.completed ? 92 : 139);
      doc.setFontSize(7.5);
      doc.text(task.completed ? t.done : t.open, pageWidth - margin - 12, y + 18, { align: "right" });
      if (task.completedBy || task.completedAt) {
        doc.setFont(pdfFontFamily, "normal");
        doc.setFontSize(7.3);
        doc.setTextColor(100, 116, 139);
        doc.text(
          [task.completedBy, task.completedAt && formatPdfDate(task.completedAt)]
            .filter(Boolean)
            .join(" / "),
          margin + 12,
          y + taskHeight - 8
        );
      }
      y += taskHeight + 8;
      await addProofPhotos(task);
    }

    y += 14;
  }

  addFooters(doc, t.footer, t.page);
  void saveFile(doc.output("blob"), options.fileName);
}

export async function downloadYachtLogPdfDocument(
  events: YachtLogPdfEvent[],
  options: YachtLogPdfOptions
) {
  const t = labels[options.language];
  const doc = await createPdfDocument();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const logo = await loadPdfImage(logoSource, 1200);
  let y = 0;

  const drawHeader = () => {
    doc.setFillColor(7, 22, 49);
    doc.rect(0, 0, pageWidth, 86, "F");
    if (logo) drawContainedImage(doc, logo, margin, 23, 154, 36);
    doc.setFont(pdfFontFamily, "bold");
    doc.setFontSize(8);
    doc.setTextColor(151, 224, 239);
    doc.text(t.activity, pageWidth - margin, 45, { align: "right" });
    y = 112;
  };

  const ensureSpace = (height: number) => {
    if (y + height <= pageHeight - 66) return;
    doc.addPage();
    drawHeader();
  };

  drawHeader();
  doc.setDrawColor(121, 211, 226);
  doc.setFillColor(244, 251, 253);
  doc.roundedRect(margin, y, contentWidth, 76, 12, 12, "FD");
  doc.setTextColor(7, 22, 49);
  doc.setFont(pdfFontFamily, "bold");
  doc.setFontSize(19);
  doc.text(t.log, margin + 18, y + 29);
  doc.setFont(pdfFontFamily, "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 91, 117);
  doc.text(
    [options.crewName, options.yachtName, t.entries(events.length)]
      .filter(Boolean)
      .join(" / "),
    margin + 18,
    y + 50
  );
  y += 102;

  events.forEach((event, index) => {
    const detailLines = doc.splitTextToSize(event.detail || "-", contentWidth - 116) as string[];
    const height = Math.max(62, detailLines.length * 12 + 38);
    ensureSpace(height + 10);

    doc.setDrawColor(204, 222, 230);
    doc.setFillColor(249, 252, 253);
    doc.roundedRect(margin + 20, y, contentWidth - 20, height, 9, 9, "FD");
    doc.setFillColor(14, 116, 144);
    doc.circle(margin + 8, y + 18, 4, "F");
    if (index < events.length - 1) {
      doc.setDrawColor(186, 226, 235);
      doc.line(margin + 8, y + 24, margin + 8, y + height + 10);
    }

    doc.setFont(pdfFontFamily, "bold");
    doc.setFontSize(10);
    doc.setTextColor(7, 22, 49);
    doc.text(event.title || t.entry, margin + 34, y + 20);
    doc.setFont(pdfFontFamily, "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(detailLines, margin + 34, y + 37);
    doc.setFont(pdfFontFamily, "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(14, 116, 144);
    doc.text((event.type || t.entry).toLocaleUpperCase(options.language), pageWidth - margin - 14, y + 19, { align: "right" });
    doc.setFont(pdfFontFamily, "normal");
    doc.setTextColor(100, 116, 139);
    doc.text(formatPdfDate(event.date), pageWidth - margin - 14, y + 35, { align: "right" });
    y += height + 10;
  });

  addFooters(doc, t.logFooter, t.page);
  void saveFile(doc.output("blob"), options.fileName);
}

async function loadPdfImage(source: string, max = 960): Promise<PdfImage | null> {
  if (!source) return null;

  try {
    const imageSource = source.startsWith("data:image/")
      ? source
      : source.startsWith("/")
        ? source
        : `/api/cv-image?src=${encodeURIComponent(source)}&max=${max}&fit=inside`;
    const response = await fetch(imageSource, { cache: "force-cache" });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;
    const dataUrl = await blobToDataUrl(blob);
    if (!dataUrl) return null;
    const dimensions = await getImageDimensions(dataUrl);
    return {
      dataUrl,
      width: dimensions.width,
      height: dimensions.height,
      format: dataUrl.startsWith("data:image/png") ? "PNG" : "JPEG",
    };
  } catch {
    return null;
  }
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(blob);
  });
}

function getImageDimensions(dataUrl: string) {
  return new Promise<{ width: number; height: number }>((resolve) => {
    const image = new Image();
    image.onload = () => resolve({
      width: image.naturalWidth || 1,
      height: image.naturalHeight || 1,
    });
    image.onerror = () => resolve({ width: 1, height: 1 });
    image.src = dataUrl;
  });
}

function drawContainedImage(
  doc: any,
  image: PdfImage,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const scale = Math.min(width / image.width, height / image.height);
  const drawWidth = Math.max(1, image.width * scale);
  const drawHeight = Math.max(1, image.height * scale);
  try {
    doc.addImage(
      image.dataUrl,
      image.format,
      x + (width - drawWidth) / 2,
      y + (height - drawHeight) / 2,
      drawWidth,
      drawHeight,
      undefined,
      "FAST"
    );
  } catch {
    // An optional image must never block the operational PDF download.
  }
}

function addFooters(
  doc: any,
  note: string,
  pageLabel: (page: number, total: number) => string,
) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;

  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(23, 84, 96);
    doc.line(margin, pageHeight - 44, pageWidth - margin, pageHeight - 44);
    doc.setFont(pdfFontFamily, "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(note, margin, pageHeight - 27);
    doc.setFont(pdfFontFamily, "bold");
    doc.setTextColor(14, 116, 144);
    doc.text(pageLabel(page, pageCount), pageWidth - margin, pageHeight - 27, { align: "right" });
  }
}

/** A calendar day stays the same day in every time zone. */
function formatPdfDay(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return day ? `${day}/${month}/${year}` : "-";
}

function formatPdfDate(value?: string) {
  if (!value) return "-";
  // A plain calendar day has no time and must not move to another time zone.
  if (value.length === 10) return formatPdfDay(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
