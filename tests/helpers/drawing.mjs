import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadModule } from "./loadModule.mjs";

const nothing = () => {};
const { translations } = loadModule("app/lib/i18n.ts");

/**
 * Draws parts of the app as plain HTML, the way the server would.
 *
 * `address` is the page that is open and `account` the signed-in account.
 * `answers` are what BlueDeck's own addresses have answered: data, or an
 * error to show. An address without an answer is still loading. `old`: they
 * are from an earlier visit.
 */
export function drawing({
  address = "/",
  language = "en",
  account = null,
  answers = {},
  old = false,
  mocks = {},
} = {}) {
  const requested = [];
  const { pathname, searchParams } = new URL(address, "https://bluedeck.local");
  const database = { "app/lib/supabase.ts": { supabase: {} } };
  const memberApi = loadModule("app/lib/memberApi.ts", database);
  const shared = {
    ...database,
    "next/link": {
      __esModule: true,
      default: ({ children, href, ...rest }) => {
        // How the page changes is not part of what is drawn.
        delete rest.transitionTypes;
        return React.createElement("a", { ...rest, href }, children);
      },
      useLinkStatus: () => ({ pending: false }),
    },
    "next/navigation": {
      useRouter: () => ({ push: nothing, replace: nothing }),
      usePathname: () => pathname,
      useSearchParams: () => searchParams,
    },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({
        language,
        setLanguage: nothing,
        t: (key) => translations[language][key],
      }),
    },
    "app/lib/accountAccess.ts": {
      accountAddress: "/api/account/capabilities",
      useAccountAccess: () => account || { status: "signed-out" },
      refreshAccountAccess: nothing,
    },
    "app/lib/memberApi.ts": {
      ...memberApi,
      useMemberData: (address) => {
        requested.push(address);
        const answer = address === null ? undefined : answers[address];
        const failed = answer instanceof Error;
        return {
          data: failed || answer === undefined ? null : answer,
          error: failed ? answer : null,
          loading: address !== null && answer === undefined,
          old,
          reload: nothing,
          change: nothing,
        };
      },
    },
    ...mocks,
  };

  return {
    /** Every address the drawn parts asked for. */
    requested,
    MemberApiError: memberApi.MemberApiError,
    draw(path, name, props = {}) {
      return renderToStaticMarkup(
        React.createElement(loadModule(path, shared)[name], props),
      );
    },
  };
}

/** An account the way `useAccountAccess` reports it. */
export function signedIn(role, more = {}, person = {}) {
  const hires = ["captain", "owner", "management"].includes(role);
  const works = ["crew", "captain"].includes(role);
  return {
    status: "ready",
    userId: "90000000-0000-4000-8000-000000000001",
    person: {
      name: "Elif Kaya",
      email: "member@example.invalid",
      photo: "",
      isAdmin: false,
      ...person,
    },
    capabilities: {
      role,
      position: "",
      crewId: works ? "BDTEST01" : "",
      canManageYachts: hires,
      canPostJobs: hires,
      canApplyToJobs: works,
      canUseCrewWorkspace: works,
      canSeeCrewPersonalDetails: hires,
      profileHidden: false,
      blocksPeople: false,
      ...more,
    },
  };
}

/** What a member reads on the page, one space between the parts. */
export function readable(html) {
  return html
    .replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** The links on the page as [text, address]. */
export function links(html) {
  return [
    ...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g),
  ].map(([, href, content]) => [
    readable(content),
    href.replace(/&amp;/g, "&"),
  ]);
}

/** What the buttons on the page are called. */
export function buttons(html) {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(
    ([, attributes, content]) =>
      attributes.match(/aria-label="([^"]*)"/)?.[1] || readable(content),
  );
}
