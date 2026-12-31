import type { Language } from "./languages";
import type { ExpenseCategory, PaymentWay } from "./yachtExpenses";

type Words = Readonly<Record<Language, string>>;

export const expenseCategoryLabels: Record<ExpenseCategory, Words> = {
  fuel: { en: "Fuel and oil", tr: "Yakıt ve yağ" },
  provisions: { en: "Provisions", tr: "Kumanya" },
  marina: { en: "Marina and port", tr: "Marina ve liman" },
  maintenance: { en: "Maintenance and parts", tr: "Bakım ve parça" },
  crew: { en: "Crew", tr: "Mürettebat" },
  guests: { en: "Guests", tr: "Misafir" },
  agent: { en: "Agent and papers", tr: "Acente ve evrak" },
  transport: { en: "Transport", tr: "Ulaşım" },
  communication: { en: "Internet and phone", tr: "İnternet ve telefon" },
  other: { en: "Other", tr: "Diğer" },
};

export const paymentLabels: Record<PaymentWay, Words> = {
  card: { en: "Card", tr: "Kart" },
  cash: { en: "Cash", tr: "Nakit" },
  transfer: { en: "Transfer", tr: "Havale" },
  own: { en: "My own money", tr: "Kendi param" },
};
