"use client";

import { Bookmark, UsersRound } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import {
  SearchPage,
  WaitingSearchPage,
} from "../../components/search/SearchPage";
import { ButtonLink } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/State";
import { useAccountAccess } from "../../lib/accountAccess";
import {
  crewSearchParams,
  defaultCrewSearchFilters,
  withoutPersonalCrewFilters,
  type CrewSearchFilters,
} from "../../lib/crewSearch";
import type { DiscoverableCrewPreview } from "../../lib/findCrewData";
import { useSearchList, type FirstSearchPage } from "../../lib/searchList";
import { CrewCard } from "./CrewCard";
import { CrewFilters } from "./CrewFilters";
import {
  crewSearchParts,
  crewSearchPath,
  readCrewPage,
  readCrewSearch,
} from "./crewSearchTerms";

const copy = {
  en: {
    title: "Find crew",
    placeholder: "Position, skill or word",
    count: (total: number) => (total === 1 ? "1 profile" : `${total} profiles`),
    saved: "Saved",
    nothing: "No crew profiles yet",
    nothingText: "Crew and captains appear here as they join BlueDeck.",
  },
  tr: {
    title: "Mürettebat bul",
    placeholder: "Pozisyon, beceri veya kelime",
    count: (total: number) => `${total} profil`,
    saved: "Kaydedilenler",
    nothing: "Henüz profil yok",
    nothingText:
      "Mürettebat ve kaptanlar BlueDeck’e katıldıkça burada görünür.",
  },
};

const readFilters = (params: URLSearchParams) =>
  readCrewSearch(params) ?? defaultCrewSearchFilters;

/**
 * Looks for somebody else. The address is the only place that knows what is
 * looked for, so that nothing is lost when somebody is faster than the page.
 */
function look(change: (filters: CrewSearchFilters) => CrewSearchFilters) {
  const now = readFilters(new URLSearchParams(window.location.search));
  window.history.replaceState(null, "", crewSearchPath(change(now)));
  window.scrollTo({ top: 0 });
}

function useCrewSearch() {
  const { language } = useLanguage();
  const c = copy[language];
  const { status, capabilities } = useAccountAccess();
  const asked = readFilters(new URLSearchParams(useSearchParams()));
  // Personal details can only be searched by accounts that hire. The server
  // refuses them for everybody else, so they are left out here as well.
  const personal = capabilities?.canSeeCrewPersonalDetails === true;
  const filters = personal ? asked : withoutPersonalCrewFilters(asked);
  const head = {
    title: c.title,
    actions: capabilities?.canManageYachts ? (
      <ButtonLink href="/find-crew/saved" icon={Bookmark}>
        {c.saved}
      </ButtonLink>
    ) : null,
    placeholder: c.placeholder,
    query: filters.query,
    chosen: crewSearchParts(filters, language).map((part) => ({
      id: part.id,
      label: part.label,
      remove: () => look(part.without),
    })),
  };
  const signedOut = status === "signed-out";
  return { c, asked, filters, personal, signedOut, head };
}

/** The public list of crew. What is looked for stands in the address. */
export function CrewSearch({
  first,
}: {
  first: FirstSearchPage<DiscoverableCrewPreview> | null;
}) {
  const { c, asked, filters, personal, signedOut, head } = useCrewSearch();
  const [choosing, setChoosing] = useState(false);
  const list = useSearchList({
    address: "/api/find-crew",
    search: crewSearchParams(filters).toString(),
    first,
    read: readCrewPage,
  });

  return (
    <>
      <SearchPage
        {...head}
        onSearch={(query) =>
          look((now) => ({ ...now, query: query.slice(0, 120) }))
        }
        onClear={() => look(() => defaultCrewSearchFilters)}
        onOpenFilters={() => setChoosing(true)}
        list={list}
        count={c.count}
        empty={
          <EmptyState icon={UsersRound} title={c.nothing}>
            {c.nothingText}
          </EmptyState>
        }
        keyOf={(profile) => profile.crewId}
      >
        {(profile) => <CrewCard profile={profile} />}
      </SearchPage>
      {choosing ? (
        <CrewFilters
          // Also what was asked for before the account was known.
          filters={asked}
          personal={personal}
          signedOut={signedOut}
          onApply={(chosen) => {
            setChoosing(false);
            // The word stands in the field of the page, not in this window.
            look((now) => ({ ...chosen, query: now.query }));
          }}
          onClose={() => setChoosing(false)}
        />
      ) : null}
    </>
  );
}

/** The page while the server still looks for the first profiles. */
export function WaitingCrewSearch() {
  return <WaitingSearchPage {...useCrewSearch().head} />;
}
