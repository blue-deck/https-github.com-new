import { localDay } from "../../lib/checklists";
import type { Language } from "../../lib/languages";
import { startZip } from "../../lib/zipArchive";
import { accountCopyPage } from "./accountCopyPage";

type LinkedFile = { name: string; url: string };

const names = {
  en: {
    archive: "bluedeck-my-data",
    page: "Open me.html",
    photos: "photos",
    documents: "documents",
    yachts: "yachts",
  },
  tr: {
    archive: "bluedeck-verilerim",
    page: "Beni aç.html",
    photos: "fotoğraflar",
    documents: "belgeler",
    yachts: "yatlar",
  },
} as const;

const filesAtOnce = 3;

/**
 * Turns the answer of the server into one archive: a page to read, the same
 * data for other programs, and every photo and document.
 */
export async function packAccountCopy(
  data: Record<string, unknown>,
  language: Language,
  onProgress: (finished: number, total: number) => void,
) {
  const now = new Date();
  const text = names[language];
  const { named, files } = nameFiles(data, language);
  const zip = startZip();
  const missing = new Set<string>();

  let next = 0;
  let finished = 0;
  onProgress(0, files.length);
  await Promise.all(
    Array.from({ length: filesAtOnce }, async () => {
      while (next < files.length) {
        const file = files[next];
        next += 1;
        try {
          const response = await fetch(file.url);
          if (!response.ok) throw new Error(`${response.status}`);
          zip.add(file.name, new Uint8Array(await response.arrayBuffer()), now);
        } catch {
          missing.add(file.name);
        }
        finished += 1;
        onProgress(finished, files.length);
      }
    }),
  );

  const content = withoutFiles(named, missing) as Record<string, unknown>;
  const encoder = new TextEncoder();
  zip.add(
    text.page,
    encoder.encode(accountCopyPage(content, language, now)),
    now,
  );
  zip.add(
    "bluedeck.json",
    encoder.encode(JSON.stringify(content, null, 2)),
    now,
  );
  return {
    archive: zip.finish(),
    fileName: `${text.archive}-${localDay()}.zip`,
    missing: missing.size,
  };
}

/** Gives every linked file a place in the archive that says what it is. */
function nameFiles(data: Record<string, unknown>, language: Language) {
  const text = names[language];
  const files: LinkedFile[] = [];

  function visit(value: unknown, folder: string, label: string): unknown {
    if (Array.isArray(value)) {
      return value.map((entry) => visit(entry, folder, label));
    }
    if (!isRecord(value)) return value;
    if (typeof value.url === "string" && typeof value.extension === "string") {
      const count = files.filter((file) => file.name.startsWith(folder)).length;
      const number = String(count + 1).padStart(2, "0");
      const ending = value.extension ? `.${value.extension}` : "";
      const name = `${folder}/${[number, label].filter(Boolean).join(" ")}${ending}`;
      files.push({ name, url: value.url });
      return name;
    }
    const own = [value.title, value.name, value.yacht].find(
      (entry): entry is string => typeof entry === "string" && entry !== "",
    );
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        visit(entry, folder, own ? fileLabel(own) : label),
      ]),
    );
  }

  const named = Object.fromEntries(
    Object.entries(data).map(([section, value]) => [
      section,
      visit(
        value,
        section === "documents"
          ? text.documents
          : section === "yachts" || section === "yachtPhotos"
            ? text.yachts
            : text.photos,
        "",
      ),
    ]),
  );
  return { named, files };
}

function withoutFiles(value: unknown, missing: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => withoutFiles(entry, missing));
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        withoutFiles(entry, missing),
      ]),
    );
  }
  return typeof value === "string" && missing.has(value) ? null : value;
}

/** Letters that every system accepts in the name of a file. */
function fileLabel(value: string) {
  return value
    .replace(/[^\p{L}\p{N} .,&()'-]+|\.{2,}/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 60)
    .trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
