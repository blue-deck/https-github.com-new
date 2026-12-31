import type { AccountRole } from "./accountRoles";

type AccountType = { name: string; summary: string };

const types: Record<"en" | "tr", Record<AccountRole, AccountType>> = {
  en: {
    crew: {
      name: "Crew",
      summary: "Do your tasks on board and keep your certificates and CV.",
    },
    captain: {
      name: "Captain",
      summary: "Run your yacht with its crew, checklists and documents.",
    },
    owner: {
      name: "Yacht owner",
      summary: "See how your yachts and their crews are doing.",
    },
    management: {
      name: "Yacht management",
      summary: "Run several yachts for their owners in one place.",
    },
  },
  tr: {
    crew: {
      name: "Mürettebat",
      summary: "Yattaki görevlerini yapar, belgelerini ve CV’sini saklar.",
    },
    captain: {
      name: "Kaptan",
      summary: "Yatını ekibi, kontrol listeleri ve belgeleriyle yönetir.",
    },
    owner: {
      name: "Yat sahibi",
      summary: "Yatlarının ve ekiplerinin durumunu izler, yönetir.",
    },
    management: {
      name: "Yat yönetimi",
      summary: "Sahipleri adına birden çok yatı tek yerden yönetir.",
    },
  },
};

/** What an account type is called and what it is for. */
export function accountType(role: AccountRole, language: "en" | "tr") {
  return types[language][role];
}
