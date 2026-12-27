import type { MarketplaceAccountRole } from "./marketplaceCapabilities";

type AccountType = { name: string; summary: string };

const types: Record<
  "en" | "tr",
  Record<MarketplaceAccountRole, AccountType>
> = {
  en: {
    crew: {
      name: "Crew",
      summary: "Find work, apply for jobs and join a yacht.",
    },
    captain: {
      name: "Captain",
      summary: "Find work, and run yachts, crews and job posts.",
    },
    owner: {
      name: "Yacht owner",
      summary: "Run your yachts, post jobs and find crew.",
    },
    management: {
      name: "Yacht management",
      summary: "Run yachts for their owners, post jobs and find crew.",
    },
  },
  tr: {
    crew: {
      name: "Mürettebat",
      summary: "İş bulur, ilanlara başvurur, bir yatta görev alır.",
    },
    captain: {
      name: "Kaptan",
      summary: "Hem iş bulur hem yat, ekip ve ilan yönetir.",
    },
    owner: {
      name: "Yat sahibi",
      summary: "Yatlarını yönetir, ilan verir, mürettebat bulur.",
    },
    management: {
      name: "Yat yönetimi",
      summary: "Sahipleri adına yat yönetir, ilan verir, mürettebat bulur.",
    },
  },
};

/** What an account type is called and what it is for. */
export function accountType(
  role: MarketplaceAccountRole,
  language: "en" | "tr",
) {
  return types[language][role];
}
