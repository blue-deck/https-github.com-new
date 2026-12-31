import type { Language } from "./languages";

/** The kinds of yachts BlueDeck knows, as they are kept. */
export const yachtTypes = [
  "motor_yacht",
  "sailing_yacht",
  "catamaran",
  "motor_catamaran",
  "gulet",
  "expedition_yacht",
  "classic_yacht",
  "support_vessel",
  "chase_boat",
  "commercial_vessel",
  "new_build",
] as const;

export type YachtType = (typeof yachtTypes)[number];

const labels: Record<YachtType, Record<Language, string>> = {
  motor_yacht: { en: "Motor yacht", tr: "Motor yat" },
  sailing_yacht: { en: "Sailing yacht", tr: "Yelkenli yat" },
  catamaran: { en: "Catamaran", tr: "Katamaran" },
  motor_catamaran: { en: "Motor catamaran", tr: "Motor katamaran" },
  gulet: { en: "Gulet", tr: "Gulet" },
  expedition_yacht: { en: "Expedition yacht", tr: "Expedition yat" },
  classic_yacht: { en: "Classic yacht", tr: "Klasik yat" },
  support_vessel: { en: "Support vessel", tr: "Destek teknesi" },
  chase_boat: { en: "Chase boat", tr: "Takip botu" },
  commercial_vessel: { en: "Commercial vessel", tr: "Ticari tekne" },
  new_build: { en: "New build", tr: "Yeni inşa" },
};

export function isYachtType(value: unknown): value is YachtType {
  return yachtTypes.includes(value as YachtType);
}

export function yachtTypeLabel(type: YachtType, language: Language) {
  return labels[type][language];
}
