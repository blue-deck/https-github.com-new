import { translatePhrase } from "./i18n";
import type { Language } from "./languages";
import type { YachtDepartmentId } from "./yachtOperations";

/** Names of positions, departments and kinds of work in the member's language. */

const departments: Record<YachtDepartmentId, Record<Language, string>> = {
  Command: { en: "Command", tr: "Komuta" },
  Deck: { en: "Deck", tr: "Güverte" },
  Engineering: { en: "Engineering", tr: "Makine" },
  Interior: { en: "Interior", tr: "İç hizmetler" },
  Galley: { en: "Galley", tr: "Mutfak" },
  Purser: { en: "Purser", tr: "Purser" },
  Guest: { en: "Guests", tr: "Misafir" },
  Toys: { en: "Watersports", tr: "Su sporları" },
  Safety: { en: "Safety", tr: "Emniyet" },
  Security: { en: "Security", tr: "Güvenlik" },
  Medical: { en: "Medical", tr: "Sağlık" },
};

export function departmentLabel(department: string, language: Language) {
  return departments[department as YachtDepartmentId]?.[language] || department;
}

export function positionLabel(position: string, language: Language) {
  return position ? translatePhrase(position, language) : "";
}

const workAreas: Record<string, Record<Language, string>> = {
  deck: { en: "Deck", tr: "Güverte" },
  interior: { en: "Interior", tr: "İç hizmetler" },
  maintenance: { en: "Maintenance", tr: "Bakım" },
  engineering: { en: "Engineering", tr: "Makine" },
  safety: { en: "Safety", tr: "Emniyet" },
  galley: { en: "Galley", tr: "Mutfak" },
  guest: { en: "Guests", tr: "Misafir" },
};

/** The kind of work a checklist belongs to. */
export function workAreaLabel(category: string, language: Language) {
  return workAreas[category]?.[language] || category;
}
