"use client";

import { Bookmark, UsersRound } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../components/LanguageProvider";
import { SearchPage, WaitingSearchPage } from "../components/search/SearchPage";
import { ButtonLink } from "../components/ui/Button";
import { EmptyState } from "../components/ui/State";
import { useAccountAccess } from "../lib/accountAccess";
import {
  crewSearchParams,
  defaultCrewSearchFilters,
  withoutPersonalCrewFilters,
  type CrewSearchFilters,
} from "../lib/crewSearch";
import type { DiscoverableCrewPreview } from "../lib/findCrewData";
import { useSearchList, type FirstSearchPage } from "../lib/searchList";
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

/** The public list of crew. What is looked for stands in the address. */
export function CrewSearch({
  first,
}: {
  first: FirstSearchPage<DiscoverableCrewPreview> | null;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { capabilities } = useAccountAccess();
  const params = useSearchParams();
  const [choosing, setChoosing] = useState(false);
  // Personal details can only be searched by accounts that hire. The server
  // refuses them for everybody else, so they are left out here as well.
  const personal = capabilities?.canSeeCrewPersonalDetails === true;
  const asked =
    readCrewSearch(new URLSearchParams(params)) ?? defaultCrewSearchFilters;
  const filters = personal ? asked : withoutPersonalCrewFilters(asked);
  const list = useSearchList({
    address: "/api/find-crew",
    search: crewSearchParams(filters).toString(),
    first,
    read: readCrewPage,
  });

  function look(update: Partial<CrewSearchFilters>) {
    const page = crewSearchPath({ ...filters, ...update });
    window.history.replaceState(null, "", page);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <SearchPage
        title={c.title}
        actions={
          capabilities?.canManageYachts ? (
            <ButtonLink href="/find-crew/saved" icon={Bookmark}>
              {c.saved}
            </ButtonLink>
          ) : null
        }
        placeholder={c.placeholder}
        query={filters.query}
        onSearch={(query) => look({ query: query.slice(0, 120) })}
        chosen={crewSearchParts(filters, language).map((part) => ({
          label: part.label,
          remove: () => look(part.without),
        }))}
        onClear={() => look(defaultCrewSearchFilters)}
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
          filters={filters}
          personal={personal}
          onApply={(chosen) => {
            setChoosing(false);
            look(chosen);
          }}
          onClose={() => setChoosing(false)}
        />
      ) : null}
    </>
  );
}

/** The page while the server still looks for the first profiles. */
export function WaitingCrewSearch() {
  const c = copy[useLanguage().language];
  return <WaitingSearchPage title={c.title} placeholder={c.placeholder} />;
}
