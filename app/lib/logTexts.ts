import { formatDay } from "./dates";
import type { Language } from "./languages";
import { formatNumber } from "./numbers";
import type { DrillKind, LogEntry, LogKind } from "./yachtLog";

type Words = Readonly<Record<Language, string>>;

export const logKindLabels: Record<LogKind, Words> = {
  voyage: { en: "Voyage", tr: "Seyir" },
  fuel: { en: "Fuel", tr: "Yakıt" },
  drill: { en: "Drill", tr: "Tatbikat" },
  incident: { en: "Incident", tr: "Olay" },
  note: { en: "Note", tr: "Not" },
};

export const drillLabels: Record<DrillKind, Words> = {
  fire: { en: "Fire drill", tr: "Yangın tatbikatı" },
  abandon_ship: { en: "Abandon ship drill", tr: "Yatı terk tatbikatı" },
  man_overboard: {
    en: "Man overboard drill",
    tr: "Denize adam düştü tatbikatı",
  },
  first_aid: { en: "First aid drill", tr: "İlk yardım tatbikatı" },
  steering: { en: "Emergency steering drill", tr: "Acil dümen tatbikatı" },
  pollution: { en: "Oil spill drill", tr: "Deniz kirliliği tatbikatı" },
  security: { en: "Security drill", tr: "Güvenlik tatbikatı" },
  other: { en: "Other drill", tr: "Diğer tatbikat" },
};

const directions: Record<string, Words> = {
  N: { en: "north", tr: "kuzey" },
  NE: { en: "north-east", tr: "kuzeydoğu" },
  E: { en: "east", tr: "doğu" },
  SE: { en: "south-east", tr: "güneydoğu" },
  S: { en: "south", tr: "güney" },
  SW: { en: "south-west", tr: "güneybatı" },
  W: { en: "west", tr: "batı" },
  NW: { en: "north-west", tr: "kuzeybatı" },
};
export const directionLabel = (direction: string, language: Language) =>
  directions[direction]?.[language] || "";

/** What the forces of Beaufort are called, from 0 to 12. */
export const windNames: Record<Language, readonly string[]> = {
  en: [
    "Calm",
    "Light air",
    "Light breeze",
    "Gentle breeze",
    "Moderate breeze",
    "Fresh breeze",
    "Strong breeze",
    "Near gale",
    "Gale",
    "Strong gale",
    "Storm",
    "Violent storm",
    "Hurricane",
  ],
  tr: [
    "Sakin",
    "Esinti",
    "Hafif rüzgâr",
    "Tatlı rüzgâr",
    "Orta rüzgâr",
    "Sert rüzgâr",
    "Kuvvetli rüzgâr",
    "Fırtınamsı rüzgâr",
    "Fırtına",
    "Kuvvetli fırtına",
    "Tam fırtına",
    "Çok şiddetli fırtına",
    "Kasırga",
  ],
};

/** The Douglas sea scale, from 0 to 9. */
export const seaNames: Record<Language, readonly string[]> = {
  en: [
    "Calm, like glass",
    "Calm, rippled",
    "Smooth",
    "Slight",
    "Moderate",
    "Rough",
    "Very rough",
    "High",
    "Very high",
    "Phenomenal",
  ],
  tr: [
    "Çarşaf gibi",
    "Hafif kırışık",
    "Sakin",
    "Az dalgalı",
    "Orta dalgalı",
    "Kaba dalgalı",
    "Çok kaba dalgalı",
    "Yüksek dalgalı",
    "Çok yüksek dalgalı",
    "Olağanüstü",
  ],
};

export const milesText = (miles: number, language: Language) =>
  `${formatNumber(miles, language)} ${language === "tr" ? "mil" : "nm"}`;

export const litresText = (litres: number, language: Language) =>
  `${formatNumber(litres, language)} L`;

/** 6 h 40 min */
export function durationText(minutes: number, language: Language) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  const [h, min] = language === "tr" ? ["sa", "dk"] : ["h", "min"];
  return [hours ? `${hours} ${h}` : "", rest || !hours ? `${rest} ${min}` : ""]
    .filter(Boolean)
    .join(" ");
}

/** What an entry is about, in one line. */
export function logTitle(entry: LogEntry, language: Language) {
  switch (entry.kind) {
    case "voyage":
      return [entry.fromPlace, entry.toPlace].filter(Boolean).join(" → ");
    case "fuel": {
      const tr = language === "tr";
      return [
        entry.fuel
          ? `${litresText(entry.fuel, language)} ${tr ? "yakıt" : "fuel"}`
          : "",
        entry.water
          ? `${litresText(entry.water, language)} ${tr ? "su" : "water"}`
          : "",
      ]
        .filter(Boolean)
        .join(", ");
    }
    case "drill":
      return entry.drill
        ? drillLabels[entry.drill][language]
        : logKindLabels.drill[language];
    default:
      return entry.details.split("\n")[0];
  }
}

/** 08:30 – 14:10, or with the day of arrival when that is another one. */
export function timesText(
  { day, startsAt, endsOn, endsAt }: LogEntry,
  language: Language,
) {
  const end =
    endsAt && endsOn && endsOn !== day
      ? `${formatDay(endsOn, language)} ${endsAt}`
      : endsAt;
  return [startsAt, end].filter(Boolean).join(" – ");
}

export function weatherText(
  { wind, windFrom, sea }: LogEntry,
  language: Language,
) {
  const tr = language === "tr";
  const from = directionLabel(windFrom, language);
  return [
    wind === null
      ? ""
      : `${windNames[language][wind]} (${wind} ${tr ? "bofor" : "Bft"})`,
    from ? (tr ? `${from} yönünden` : `from the ${from}`) : "",
    sea === null
      ? ""
      : `${tr ? "deniz" : "sea"}: ${seaNames[language][sea].toLocaleLowerCase(tr ? "tr" : "en")}`,
  ]
    .filter(Boolean)
    .join(", ");
}
