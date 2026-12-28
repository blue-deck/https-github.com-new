import type { jsPDF } from "jspdf";
import { pdfFontFamily } from "./pdfFonts";

export type PdfTextStyle = {
  size: number;
  color: string;
  bold?: boolean;
  /** From one line to the next; 1.45 times the size unless given. */
  leading?: number;
};

/** How much sharper than a point a line drawn as a picture is. */
const sharpness = 4;

/**
 * Writes text into a PDF. What the font of the PDF has no letters for, such as
 * Arabic, Chinese or a symbol, is drawn as a picture of the line instead.
 */
export function pdfPen(doc: jsPDF) {
  const canvas = document.createElement("canvas").getContext("2d");

  function choose({ size, bold }: PdfTextStyle) {
    doc.setFont(pdfFontFamily, bold ? "bold" : "normal");
    doc.setFontSize(size);
  }

  function hasLettersFor(text: string) {
    const { metadata } = doc.getFont() as unknown as {
      metadata: { characterToGlyph: (letter: number) => number };
    };
    return [...text].every(
      (letter) => metadata.characterToGlyph(letter.codePointAt(0)!) !== 0,
    );
  }

  /** Makes the canvas write with whatever letters this device has. */
  function chooseOnCanvas({ size, bold, color }: PdfTextStyle) {
    if (!canvas) throw new Error("This browser cannot draw text.");
    canvas.font = `${bold ? 700 : 400} ${size * sharpness}px system-ui, sans-serif`;
    canvas.fillStyle = color;
    return canvas;
  }

  function widthOf(text: string, style: PdfTextStyle) {
    choose(style);
    return hasLettersFor(text)
      ? doc.getTextWidth(text)
      : chooseOnCanvas(style).measureText(text).width / sharpness;
  }

  /**
   * The text in lines that fit; a line break in it stays one. Words joined by
   * a space that does not break (U+00A0) stay together.
   */
  function linesOf(text: string, style: PdfTextStyle, width: number) {
    const fits = (line: string) => widthOf(line, style) <= width;
    const lines: string[] = [];
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/[^\S\u00a0]+/)) {
        const longer = line ? `${line} ${word}` : word;
        if (fits(longer)) {
          line = longer;
          continue;
        }
        if (line) lines.push(line);
        // A word wider than the column goes on in the next line.
        let rest = [...word];
        while (rest.length > 1 && !fits(rest.join(""))) {
          let end = rest.length - 1;
          while (end > 1 && !fits(rest.slice(0, end).join(""))) end--;
          lines.push(rest.slice(0, end).join(""));
          rest = rest.slice(end);
        }
        line = rest.join("");
      }
      lines.push(line);
    }
    return lines;
  }

  const leadingOf = ({ size, leading }: PdfTextStyle) => leading ?? size * 1.45;

  return {
    widthOf,
    linesOf,
    leadingOf,

    /** Writes one line below `top`, from `x` on or up to it. */
    line(
      text: string,
      x: number,
      top: number,
      style: PdfTextStyle,
      { atEnd, link }: { atEnd?: boolean; link?: string } = {},
    ) {
      if (!text) return;
      const width = widthOf(text, style);
      const height = leadingOf(style);
      const left = atEnd ? x - width : x;
      // Letters stand in the middle of their line.
      const baseline = top + height / 2 + style.size * 0.36;
      if (hasLettersFor(text)) {
        doc.setTextColor(style.color);
        doc.text(text, left, baseline);
      } else {
        const page = chooseOnCanvas(style);
        page.canvas.width = Math.ceil(width * sharpness) + 2;
        page.canvas.height = Math.ceil(style.size * 1.7 * sharpness);
        // A new size makes a canvas forget how it writes.
        chooseOnCanvas(style).fillText(text, 1, style.size * 1.25 * sharpness);
        doc.addImage(
          page.canvas,
          "PNG",
          left,
          baseline - style.size * 1.25,
          page.canvas.width / sharpness,
          page.canvas.height / sharpness,
        );
      }
      if (link) doc.link(left, top, width, height, { url: link });
    },
  };
}
