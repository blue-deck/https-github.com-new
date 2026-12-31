import { formatShortDay } from "./dates";
import type { Language } from "./languages";
import { formatNumber } from "./numbers";
import { searchText } from "./searchText";
import {
  hoursLeft,
  type EquipmentKind,
  type Service,
  type ServiceState,
} from "./yachtCare";

type Words = Readonly<Record<Language, string>>;

export const equipmentKindLabels: Record<EquipmentKind, Words> = {
  engine: { en: "Main engine", tr: "Ana makine" },
  generator: { en: "Generator", tr: "Jeneratör" },
  gearbox: { en: "Gearbox and shaft", tr: "Şanzıman ve şaft" },
  electrical: { en: "Electrical system", tr: "Elektrik sistemi" },
  water: { en: "Water and pumps", tr: "Su ve pompalar" },
  climate: { en: "Climate and cooling", tr: "Klima ve soğutma" },
  navigation: { en: "Navigation and radio", tr: "Seyir ve haberleşme" },
  safety: { en: "Safety equipment", tr: "Güvenlik ekipmanı" },
  anchoring: { en: "Anchor and windlass", tr: "Demir ve ırgat" },
  tender: { en: "Tender and water toys", tr: "Servis botu ve su oyuncakları" },
  rigging: { en: "Rigging and sails", tr: "Arma ve yelkenler" },
  hull: { en: "Hull", tr: "Gövde" },
  galley: { en: "Galley and laundry", tr: "Mutfak ve çamaşırhane" },
  other: { en: "Other", tr: "Diğer" },
};

export type ReadyService = Words & { months?: number; hours?: number };

/**
 * What is usually done to such equipment, and how often. General practice
 * only: the page says that the maker's manual comes first.
 */
export const readyServices: Record<EquipmentKind, readonly ReadyService[]> = {
  engine: [
    {
      en: "Engine oil and filter",
      tr: "Motor yağı ve filtresi",
      months: 12,
      hours: 250,
    },
    { en: "Fuel filters", tr: "Yakıt filtreleri", months: 12, hours: 500 },
    {
      en: "Sea water pump impeller",
      tr: "Deniz suyu pompası impelleri",
      months: 12,
      hours: 500,
    },
    { en: "Air filter", tr: "Hava filtresi", months: 12, hours: 500 },
    {
      en: "Belts and hoses check",
      tr: "Kayış ve hortum kontrolü",
      months: 6,
      hours: 250,
    },
    { en: "Zinc anodes", tr: "Çinko tutyalar", months: 6 },
    { en: "Coolant", tr: "Soğutma suyu (antifriz)", months: 24 },
    { en: "Heat exchanger cleaning", tr: "Eşanjör temizliği", months: 24 },
  ],
  generator: [
    {
      en: "Generator oil and filter",
      tr: "Jeneratör yağı ve filtresi",
      months: 12,
      hours: 250,
    },
    { en: "Fuel filters", tr: "Yakıt filtreleri", months: 12, hours: 500 },
    {
      en: "Sea water pump impeller",
      tr: "Deniz suyu pompası impelleri",
      months: 12,
      hours: 500,
    },
    { en: "Air filter", tr: "Hava filtresi", months: 12, hours: 500 },
    { en: "Zinc anodes", tr: "Çinko tutyalar", months: 6 },
    { en: "Coolant", tr: "Soğutma suyu (antifriz)", months: 24 },
  ],
  gearbox: [
    { en: "Gearbox oil", tr: "Şanzıman yağı", months: 12, hours: 500 },
    {
      en: "Shaft and coupling check",
      tr: "Şaft ve kaplin kontrolü",
      months: 12,
    },
  ],
  electrical: [
    { en: "Battery check", tr: "Akü kontrolü", months: 3 },
    {
      en: "Residual current device test",
      tr: "Kaçak akım rölesi testi",
      months: 1,
    },
    {
      en: "Shore power cable and plug check",
      tr: "Sahil elektriği kablo ve fiş kontrolü",
      months: 6,
    },
  ],
  water: [
    {
      en: "Bilge pump and alarm test",
      tr: "Sintine pompası ve alarmı testi",
      months: 1,
    },
    { en: "Watermaker filters", tr: "Su yapıcı filtreleri", months: 3 },
    {
      en: "Fresh water tank cleaning",
      tr: "Tatlı su tankı temizliği",
      months: 12,
    },
    {
      en: "Black water system service",
      tr: "Pis su sistemi bakımı",
      months: 12,
    },
  ],
  climate: [
    { en: "Air conditioning filters", tr: "Klima filtreleri", months: 1 },
    {
      en: "Sea strainer cleaning",
      tr: "Deniz suyu süzgeci temizliği",
      months: 1,
    },
    { en: "Condenser cleaning", tr: "Kondenser temizliği", months: 12 },
  ],
  navigation: [
    {
      en: "Navigation lights check",
      tr: "Seyir fenerleri kontrolü",
      months: 1,
    },
    { en: "Radio and AIS test", tr: "Telsiz ve AIS testi", months: 1 },
    { en: "Compass adjustment", tr: "Pusula ayarı", months: 24 },
  ],
  safety: [
    { en: "Life raft service", tr: "Can salı servisi", months: 12 },
    { en: "Fire extinguisher service", tr: "Yangın tüpü bakımı", months: 12 },
    {
      en: "Fixed fire system service",
      tr: "Sabit yangın söndürme sistemi bakımı",
      months: 12,
    },
    {
      en: "Smoke and fire alarm test",
      tr: "Duman ve yangın alarmı testi",
      months: 1,
    },
    { en: "EPIRB test", tr: "EPIRB testi", months: 1 },
    { en: "Life jacket check", tr: "Can yeleği kontrolü", months: 12 },
  ],
  anchoring: [
    { en: "Windlass service", tr: "Irgat bakımı", months: 12 },
    {
      en: "Anchor and chain check",
      tr: "Demir ve zincir kontrolü",
      months: 12,
    },
  ],
  tender: [
    {
      en: "Outboard engine service",
      tr: "Dıştan takma motor bakımı",
      months: 12,
      hours: 100,
    },
    {
      en: "Crane and davit check",
      tr: "Vinç ve matafora kontrolü",
      months: 12,
    },
  ],
  rigging: [
    { en: "Standing rigging check", tr: "Sabit donanım kontrolü", months: 12 },
    { en: "Sails check", tr: "Yelken kontrolü", months: 12 },
    { en: "Winch service", tr: "Vinç bakımı", months: 12 },
  ],
  hull: [
    {
      en: "Haul-out and antifouling",
      tr: "Karaya çekme ve zehirli boya",
      months: 12,
    },
    { en: "Hull anodes", tr: "Gövde tutyaları", months: 12 },
    { en: "Sea valves check", tr: "Deniz vanaları kontrolü", months: 3 },
    {
      en: "Shaft seal and rudder check",
      tr: "Şaft salmastrası ve dümen kontrolü",
      months: 12,
    },
  ],
  galley: [
    { en: "Gas leak test", tr: "Gaz kaçağı testi", months: 12 },
    { en: "Cooker hood filter", tr: "Davlumbaz filtresi", months: 1 },
  ],
  other: [],
};

const known = Object.values(readyServices).flat();

/** A ready-made title is kept in English and read in the own language. */
export function serviceLabel(title: string, language: Language) {
  return known.find(({ en }) => en === title)?.[language] || title;
}

export function serviceTitleFrom(written: string) {
  const wanted = searchText(written);
  const ready = known.find(
    ({ en, tr }) => searchText(en) === wanted || searchText(tr) === wanted,
  );
  return ready?.en || written.trim();
}

/** Every 250 hours or 12 months. */
export function intervalText(
  { everyMonths, everyHours }: Pick<Service, "everyMonths" | "everyHours">,
  language: Language,
) {
  const hours = everyHours && formatNumber(everyHours, language);
  if (language === "tr") {
    const months =
      everyMonths === 12
        ? "yılda"
        : everyMonths === 1
          ? "ayda"
          : `${everyMonths} ayda`;
    if (hours && everyMonths) return `${hours} saatte ya da ${months} bir`;
    return hours ? `${hours} saatte bir` : `${months} bir`;
  }
  const months =
    everyMonths === 12
      ? "year"
      : everyMonths === 1
        ? "month"
        : `${everyMonths} months`;
  if (hours && everyMonths) return `every ${hours} hours or ${months}`;
  return `every ${hours ? `${hours} hours` : months}`;
}

export function hoursText(hours: number, language: Language) {
  const shown = formatNumber(hours, language);
  return language === "tr"
    ? `${shown} saat`
    : `${shown} ${hours === 1 ? "hour" : "hours"}`;
}

/** When it has to be done, in a few words: by day or by what is left. */
export function dueText(
  service: Pick<Service, "nextDueOn" | "nextDueHours" | "everyHours">,
  hours: number | null,
  state: ServiceState,
  language: Language,
  today: string,
) {
  const tr = language === "tr";
  const left = hoursLeft(service, hours);
  const day = formatShortDay(service.nextDueOn, language);
  const byDay = service.nextDueOn !== null;
  if (state === "unknown") return tr ? "Son tarihi girin" : "Add last date";
  if (state === "late") {
    if (byDay && service.nextDueOn! < today) {
      return tr ? `Gecikti · ${day}` : `Late · ${day}`;
    }
    const over = hoursText(-(left || 0), language);
    return left === 0
      ? tr
        ? "Saati geldi"
        : "Due now"
      : tr
        ? `${over} geçti`
        : `${over} over`;
  }
  const hoursFirst =
    left !== null &&
    (!byDay || left <= Math.max(10, (service.everyHours || 0) * 0.1));
  if (!hoursFirst) return day;
  return tr
    ? `${hoursText(left, language)} kaldı`
    : `${hoursText(left, language)} left`;
}
