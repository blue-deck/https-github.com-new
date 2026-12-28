"use client";

import { BriefcaseBusiness } from "lucide-react";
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
import type { PublicJobCard } from "../../lib/jobPosts";
import {
  createDefaultPublicJobSearchFilters,
  publicJobSearchParams,
  publicJobSearchSorts,
  type PublicJobSearchFilters,
  type PublicJobSearchSort,
} from "../../lib/publicJobSearch";
import { useSearchList, type FirstSearchPage } from "../../lib/searchList";
import { JobAlertOffer } from "./JobAlertOffer";
import { JobCard } from "./JobCard";
import { JobFilters } from "./JobFilters";
import {
  jobSearchParts,
  jobSearchPath,
  readJobPage,
  readJobSearch,
} from "./jobSearchTerms";

const copy = {
  en: {
    title: "Yacht jobs",
    placeholder: "Position, place or word",
    count: (total: number) =>
      total === 1 ? "1 open job" : `${total} open jobs`,
    sorts: {
      newest: "Newest",
      start_soonest: "Starting soonest",
      salary_highest: "Highest salary",
      salary_lowest: "Lowest salary",
      yacht_length_desc: "Largest yacht",
      yacht_length_asc: "Smallest yacht",
    },
    nothing: "No open jobs right now",
    nothingText: "New job posts appear here as soon as they are published.",
    postJob: "Post a job",
  },
  tr: {
    title: "Yat iş ilanları",
    placeholder: "Pozisyon, yer veya kelime",
    count: (total: number) => `${total} açık ilan`,
    sorts: {
      newest: "En yeni",
      start_soonest: "Başlangıcı en yakın",
      salary_highest: "Maaşı en yüksek",
      salary_lowest: "Maaşı en düşük",
      yacht_length_desc: "Yatı en büyük",
      yacht_length_asc: "Yatı en küçük",
    },
    nothing: "Şu anda açık ilan yok",
    nothingText: "Yeni ilanlar yayınlandığı anda burada görünür.",
    postJob: "İlan ver",
  },
};

const readFilters = (params: URLSearchParams) =>
  readJobSearch(params) ?? createDefaultPublicJobSearchFilters();

/**
 * Looks for something else. The address is the only place that knows what is
 * looked for, so that nothing is lost when somebody is faster than the page.
 */
function look(
  change: (filters: PublicJobSearchFilters) => PublicJobSearchFilters,
) {
  const now = readFilters(new URLSearchParams(window.location.search));
  window.history.replaceState(null, "", jobSearchPath(change(now)));
  window.scrollTo({ top: 0 });
}

function useJobSearch() {
  const { language } = useLanguage();
  const c = copy[language];
  const filters = readFilters(new URLSearchParams(useSearchParams()));
  const head = {
    title: c.title,
    placeholder: c.placeholder,
    query: filters.query,
    chosen: jobSearchParts(filters, language).map((part) => ({
      id: part.id,
      label: part.label,
      remove: () => look(part.without),
    })),
  };
  return { c, filters, head };
}

/** The public list of job posts. What is looked for stands in the address. */
export function JobSearch({
  first,
}: {
  first: FirstSearchPage<PublicJobCard> | null;
}) {
  const { c, filters, head } = useJobSearch();
  const account = useAccountAccess();
  const [choosing, setChoosing] = useState(false);
  const list = useSearchList({
    address: "/api/jobs",
    search: publicJobSearchParams(filters).toString(),
    first,
    read: readJobPage,
  });

  return (
    <>
      <SearchPage
        {...head}
        onSearch={(query) =>
          look((now) => ({ ...now, query: query.slice(0, 120) }))
        }
        onClear={() => look(createDefaultPublicJobSearchFilters)}
        onOpenFilters={() => setChoosing(true)}
        list={list}
        count={c.count}
        sort={{
          value: filters.sort,
          options: publicJobSearchSorts.map((value) => ({
            value,
            label: c.sorts[value],
          })),
          onChange: (value) => {
            const sort = value as PublicJobSearchSort;
            look((now) => ({
              ...now,
              sort,
              // Salaries can only be put in order in one currency.
              ...(sort.startsWith("salary_")
                ? {
                    salaryCurrency: now.salaryCurrency ?? "EUR",
                    salaryPeriod: now.salaryPeriod ?? "month",
                  }
                : {}),
            }));
          },
        }}
        empty={
          <EmptyState
            icon={BriefcaseBusiness}
            title={c.nothing}
            action={
              account.capabilities?.canPostJobs ? (
                <ButtonLink href="/hiring/jobs/new" tone="primary">
                  {c.postJob}
                </ButtonLink>
              ) : null
            }
          >
            {c.nothingText}
          </EmptyState>
        }
        below={
          list.state === "ready" ? <JobAlertOffer filters={filters} /> : null
        }
        keyOf={(job) => job.id}
      >
        {(job) => <JobCard job={job} />}
      </SearchPage>
      {choosing ? (
        <JobFilters
          filters={filters}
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

/** The page while the server still looks for the first job posts. */
export function WaitingJobSearch() {
  return <WaitingSearchPage {...useJobSearch().head} />;
}
