import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { jsPDF } from "jspdf";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { loadModule } from "./loadModule.mjs";

const root = new URL("../../", import.meta.url);

/**
 * Runs one of the PDF functions of `path` and reads what it saves: the text
 * of the first page, its width, where every piece of text ends, and how many
 * pages there are.
 */
export async function pdfPage(context, create, path) {
  // Whatever the font has no letters for would be drawn here; it has to have
  // them all.
  const { document } = globalThis;
  globalThis.document = { createElement: () => ({ getContext: () => null }) };
  context.after(() => Object.assign(globalThis, { document }));
  context.mock.method(globalThis, "fetch", async (source) => {
    if (!String(source).startsWith("/fonts/")) {
      return new Response(null, { status: 404 });
    }
    return new Response(await readFile(new URL(`public${source}`, root)));
  });
  let saved = null;
  let fileName = "";
  await create(
    loadModule(path, {
      jspdf: { jsPDF },
      "app/lib/saveFile.ts": {
        saveFile: (file, name) => {
          saved = file;
          fileName = name;
        },
      },
    }),
  );
  assert.equal(saved?.type, "application/pdf", "the PDF must be saved");
  const pdf = await getDocument({
    data: new Uint8Array(await saved.arrayBuffer()),
    verbosity: 0,
  }).promise;
  const page = await pdf.getPage(1);
  const { items } = await page.getTextContent();
  return {
    fileName,
    pages: pdf.numPages,
    text: items
      .map((item) => item.str)
      .join(" ")
      .replace(/\s+/g, " "),
    width: page.getViewport({ scale: 1 }).width,
    ends: items.map((item) => ({
      text: item.str,
      right: item.transform[4] + item.width,
    })),
  };
}

export function expectTexts(text, expected) {
  for (const part of expected) {
    assert.ok(text.includes(part), `${part} missing from: ${text}`);
  }
}
