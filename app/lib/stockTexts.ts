import type { Language } from "./languages";
import { formatNumber } from "./numbers";
import type { ItemCategory, ItemUnit, StockChange } from "./yachtStock";

type Words = Readonly<Record<Language, string>>;

export const categoryLabels: Record<ItemCategory, Words> = {
  spares: { en: "Spare parts", tr: "Yedek parça" },
  consumables: { en: "Oils and filters", tr: "Yağ ve sarf" },
  safety: { en: "Safety", tr: "Güvenlik" },
  medical: { en: "Medicine", tr: "İlaç" },
  tools: { en: "Tools", tr: "Aletler" },
  deck: { en: "Deck", tr: "Güverte" },
  cleaning: { en: "Cleaning", tr: "Temizlik" },
  galley: { en: "Galley", tr: "Mutfak" },
  provisions: { en: "Food", tr: "Kumanya" },
  drinks: { en: "Drinks", tr: "İçecek" },
  guests: { en: "For guests", tr: "Misafir" },
  other: { en: "Other", tr: "Diğer" },
};

/** The unit of one, and of several. */
const units: Record<ItemUnit, { en: [string, string]; tr: string }> = {
  piece: { en: ["piece", "pieces"], tr: "adet" },
  pack: { en: ["pack", "packs"], tr: "paket" },
  box: { en: ["box", "boxes"], tr: "kutu" },
  bottle: { en: ["bottle", "bottles"], tr: "şişe" },
  can: { en: ["can", "cans"], tr: "teneke" },
  set: { en: ["set", "sets"], tr: "takım" },
  pair: { en: ["pair", "pairs"], tr: "çift" },
  litre: { en: ["litre", "litres"], tr: "litre" },
  kilo: { en: ["kilo", "kilos"], tr: "kilo" },
  metre: { en: ["metre", "metres"], tr: "metre" },
  roll: { en: ["roll", "rolls"], tr: "rulo" },
};

export function unitLabel(unit: ItemUnit, language: Language, amount = 2) {
  if (language === "tr") return units[unit].tr;
  return units[unit].en[amount === 1 ? 0 : 1];
}

/** 6 bottles */
export function quantityText(
  amount: number,
  unit: ItemUnit,
  language: Language,
) {
  return `${formatNumber(amount, language, 2)} ${unitLabel(unit, language, amount)}`;
}

/** Elif took 2 pieces */
export function changeText(
  { kind, amount, by }: Pick<StockChange, "kind" | "amount" | "by">,
  unit: ItemUnit,
  language: Language,
) {
  const much = quantityText(amount, unit, language);
  if (language === "tr") {
    const who = by || "Eski bir üye";
    return {
      used: `${who} ${much} aldı`,
      added: `${who} ${much} ekledi`,
      counted: `${who} saydı: ${much}`,
    }[kind];
  }
  const who = by || "A former member";
  return {
    used: `${who} took ${much}`,
    added: `${who} added ${much}`,
    counted: `${who} counted ${much}`,
  }[kind];
}
