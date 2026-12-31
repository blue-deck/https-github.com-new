import type { Language } from "./languages";

const locales: Record<Language, string> = { en: "en-GB", tr: "tr-TR" };

/** 1240.5 is 1.240,5 in Turkish and 1,240.5 in English. */
export function formatNumber(value: number, language: Language, decimals = 1) {
  return new Intl.NumberFormat(locales[language], {
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatMoney(
  amount: number,
  currency: string,
  language: Language,
) {
  return new Intl.NumberFormat(locales[language], {
    style: "currency",
    currency,
    // Several countries write $ or kr; only the lira needs its short sign.
    currencyDisplay: currency === "TRY" ? "narrowSymbol" : "symbol",
  }).format(amount);
}

/** How a number stands in a field, without marks between the thousands. */
export function numberText(value: number | null, language: Language) {
  if (value === null) return "";
  return language === "tr" ? String(value).replace(".", ",") : String(value);
}

/**
 * What somebody typed as a number: null for nothing, undefined when it is
 * none. Both marks work in both languages; where one of them could mean
 * either, it means what it does in the language of the page.
 */
export function numberFrom(
  text: string,
  language: Language,
): number | null | undefined {
  const typed = text.replace(/[\s\u00a0']/g, "");
  if (!typed) return null;
  if (!/^\d[\d.,]*$/.test(typed)) return undefined;
  const thousands = language === "tr" ? "." : ",";
  const last = Math.max(typed.lastIndexOf("."), typed.lastIndexOf(","));
  const mark = typed[last];
  const groups = typed.split(mark);
  const meansThousands =
    last >= 0 &&
    groups.length >= 2 &&
    groups.slice(1).every((group) => /^\d{3}$/.test(group)) &&
    (groups.length > 2 || mark === thousands);
  const plain =
    last < 0 || meansThousands
      ? typed.replace(/[.,]/g, "")
      : `${typed.slice(0, last).replace(/[.,]/g, "")}.${typed.slice(last + 1)}`;
  const value = Number(plain);
  return Number.isFinite(value) ? value : undefined;
}
