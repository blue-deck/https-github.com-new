import type { jsPDF } from "jspdf";
import { pdfPen, type PdfTextStyle } from "./pdfText";

/** Something of a known height that can be drawn anywhere. */
type Piece = {
  height: number;
  draw: (x: number, top: number) => void;
  /** Where it can be cut in two. */
  rows?: Piece[];
};

/** A piece as it looks in a column of this width. */
export type PdfPart = (width: number) => Piece;

export type PdfBlock = {
  part: PdfPart;
  /** The space above it, unless it begins a page. */
  gap: number;
  /** A title does not stay behind alone at the end of a page. */
  leads?: boolean;
};

type Words = readonly [text: string, style: PdfTextStyle];

const rowsOf = (piece: Piece) => piece.rows || [piece];

/** Builds a PDF out of parts that stand below and beside each other. */
export function pdfLayout(doc: jsPDF) {
  const pen = pdfPen(doc);

  const space =
    (height: number): PdfPart =>
    () => ({ height, draw() {} });

  const stack =
    (...parts: PdfPart[]): PdfPart =>
    (width) => {
      const rows = parts.flatMap((part) => rowsOf(part(width)));
      return {
        rows,
        height: rows.reduce((sum, { height }) => sum + height, 0),
        draw(x, top) {
          for (const { height, draw } of rows) {
            draw(x, top);
            top += height;
          }
        },
      };
    };

  /** Text in as many lines as it needs, or nothing at all. */
  const text =
    (words: string, style: PdfTextStyle): PdfPart =>
    (width) => {
      const height = pen.leadingOf(style);
      const lines = words ? pen.linesOf(words, style, width) : [];
      return stack(
        ...lines.map((line) => () => ({
          height,
          draw: (x: number, top: number) => pen.line(line, x, top, style),
        })),
      )(width);
    };

  /** Two texts at both ends of a line. One keeps its line, the other wraps. */
  const row =
    (left: Words, right: Words, wraps: "left" | "right"): PdfPart =>
    (width) => {
      const [kept, wrapped] = wraps === "left" ? [right, left] : [left, right];
      const beside = kept[0] ? pen.widthOf(...kept) + 12 : 0;
      const lines = pen.linesOf(...wrapped, width - beside);
      const leading = Math.max(
        ...[left, right].map(([, s]) => pen.leadingOf(s)),
      );
      return {
        height: lines.length * leading,
        draw(x, top) {
          const write = (words: string, end: "left" | "right", index = 0) =>
            pen.line(
              words,
              end === "left" ? x : x + width,
              top + index * leading,
              { ...(end === "left" ? left : right)[1], leading },
              { atEnd: end === "right" },
            );
          write(kept[0], wraps === "left" ? "right" : "left");
          lines.forEach((line, index) => write(line, wraps, index));
        },
      };
    };

  /** Parts next to each other; each has its share of the width. */
  const beside =
    (
      columns: ReadonlyArray<{ share: number; part: PdfPart }>,
      gap = 12,
    ): PdfPart =>
    (width) => {
      const all = columns.reduce((sum, { share }) => sum + share, 0);
      const room = width - gap * (columns.length - 1);
      const pieces = columns.map(({ share, part }) => {
        const wide = (room * share) / all;
        return { wide, piece: part(wide) };
      });
      return {
        height: Math.max(...pieces.map(({ piece }) => piece.height)),
        draw(x, top) {
          for (const { wide, piece } of pieces) {
            piece.draw(x, top);
            x += wide + gap;
          }
        },
      };
    };

  /** Short texts beside each other; what does not fit goes on below. */
  const list =
    (
      items: ReadonlyArray<{ text: string; href?: string }>,
      style: PdfTextStyle,
    ): PdfPart =>
    (width) => {
      const leading = pen.leadingOf(style);
      const lines: Array<{
        text: string;
        link?: string;
        x: number;
        y: number;
      }> = [];
      let x = 0;
      let y = 0;
      for (const { text: words, href: link } of items) {
        const [first, ...more] = pen.linesOf(words, style, width);
        const end = x + pen.widthOf(first, style);
        if (x && end > width) {
          y += leading;
          lines.push({ text: first, link, x: 0, y });
          x = end - x + 16;
        } else {
          lines.push({ text: first, link, x, y });
          x = end + 16;
        }
        for (const line of more) {
          y += leading;
          lines.push({ text: line, link, x: 0, y });
        }
      }
      return {
        height: lines.length ? y + leading : 0,
        draw(left, top) {
          for (const line of lines) {
            const { text: words, link } = line;
            pen.line(words, left + line.x, top + line.y, style, { link });
          }
        },
      };
    };

  /** A part below a thin line across the column. */
  const ruled = (color: string, above: number, part: PdfPart) =>
    stack(
      (width) => ({
        height: above,
        draw(x, top) {
          doc.setDrawColor(color).setLineWidth(0.6);
          doc.line(x, top, x + width, top);
        },
      }),
      part,
    );

  /** A part beside a coloured bar. */
  const marked =
    (color: string, part: PdfPart): PdfPart =>
    (width) => {
      const { height, draw } = part(width - 10);
      return {
        height,
        draw(x, top) {
          doc.setFillColor(color).rect(x, top + 1, 2, height - 2, "F");
          draw(x + 10, top);
        },
      };
    };

  /** A part with a picture (JPEG) at the end of the line. */
  const withPicture =
    (
      picture: string,
      size: { width: number; height: number },
      part: PdfPart,
    ): PdfPart =>
    (width) => {
      if (!picture) return part(width);
      const { height, draw } = part(width - size.width - 14);
      return {
        height: Math.max(height, size.height),
        draw(x, top) {
          draw(x, top);
          const left = x + width - size.width;
          doc.saveGraphicsState();
          doc.roundedRect(left, top, size.width, size.height, 5, 5, null);
          doc.clip().discardPath();
          doc.addImage(picture, "JPEG", left, top, size.width, size.height);
          doc.restoreGraphicsState();
        },
      };
    };

  /** Pictures (JPEG) beside each other in one line, `most` of them at most. */
  const pictures =
    (files: readonly string[], most: number, ratio: number): PdfPart =>
    (width) => {
      const gap = 10;
      const wide = (width - gap * (most - 1)) / most;
      const height = files.length ? wide / ratio : 0;
      return {
        height,
        draw(x, top) {
          files.forEach((picture, index) => {
            const left = x + index * (wide + gap);
            doc.saveGraphicsState();
            doc.roundedRect(left, top, wide, height, 5, 5, null);
            doc.clip().discardPath();
            doc.addImage(picture, "JPEG", left, top, wide, height);
            doc.restoreGraphicsState();
          });
        },
      };
    };

  /**
   * A strip of equal steps, 1 for the filled ones: the hours of a day. A thin
   * line stands after every `group` of them.
   */
  const strip =
    (
      marks: string,
      group: number,
      height: number,
      { filled, line }: { filled: string; line: string },
    ): PdfPart =>
    (width) => ({
      height,
      draw(x, top) {
        const step = width / marks.length;
        doc.setFillColor(filled);
        for (const { index, 0: run } of marks.matchAll(/1+/g)) {
          doc.rect(x + index * step, top, run.length * step, height, "F");
        }
        doc.setDrawColor(line).setLineWidth(0.4);
        for (let at = 0; at <= marks.length; at += group) {
          doc.line(x + at * step, top, x + at * step, top + height);
        }
        doc.line(x, top, x + width, top);
        doc.line(x, top + height, x + width, top + height);
      },
    });

  /**
   * Puts blocks below each other, on as many pages as they need, and answers
   * the number of the last one. A block goes on over the end of a page only
   * when much of that page would stay empty otherwise.
   */
  function fill(
    blocks: readonly PdfBlock[],
    {
      first,
      top: topOfPage,
      bottom,
      column,
      begin,
    }: {
      /** Where it begins on the first page, and on all others. */
      first: number;
      top: number;
      bottom: number;
      column: (page: number) => { x: number; width: number };
      /** Draws what lies behind the column on each of its pages. */
      begin?: (page: number) => void;
    },
  ) {
    let page = 1;
    let top = first;
    let fresh = true;

    function turn() {
      page++;
      if (page > doc.getNumberOfPages()) doc.addPage();
      doc.setPage(page);
      top = topOfPage;
      fresh = true;
      begin?.(page);
    }

    function canBegin({ height, rows }: Piece, at: number) {
      const room = bottom - at;
      return (
        height <= room || Boolean(rows && room > (bottom - topOfPage) * 0.3)
      );
    }

    doc.setPage(page);
    begin?.(page);
    blocks.forEach(({ gap, part, leads }, index) => {
      let piece = part(column(page).width);
      if (!fresh) {
        const at = top + gap;
        const next = leads ? blocks[index + 1] : undefined;
        if (
          canBegin(piece, at) &&
          (!next ||
            canBegin(
              next.part(column(page).width),
              at + piece.height + next.gap,
            ))
        ) {
          top = at;
        } else {
          turn();
          piece = part(column(page).width);
        }
      }
      const { x } = column(page);
      const whole = piece.height <= bottom - top;
      for (const { height, draw } of whole ? [piece] : rowsOf(piece)) {
        if (!fresh && top + height > bottom) turn();
        draw(x, top);
        top += height;
        fresh = false;
      }
    });
    return page;
  }

  return {
    pen,
    space,
    text,
    stack,
    row,
    beside,
    list,
    ruled,
    marked,
    withPicture,
    pictures,
    strip,
    fill,
  };
}
