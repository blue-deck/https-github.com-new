"use client";

import { SearchX, SlidersHorizontal, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { SearchList } from "../../lib/searchList";
import { useLanguage } from "../LanguageProvider";
import { PublicFooter } from "../PublicSiteChrome";
import { Button, TextButton } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { SearchInput } from "../ui/Form";
import { Page, PageHeader } from "../ui/Page";
import { EmptyState, ErrorState } from "../ui/State";
import styles from "./SearchPage.module.css";
import { WaitingCard } from "./WaitingCard";

const copy = {
  en: {
    search: "Search",
    filters: "Filters",
    chosen: "Chosen filters",
    remove: (label: string) => `Remove ${label}`,
    clear: "Clear all",
    clearShort: "Clear",
    show: "Show results",
    searching: "Searching…",
    sort: "Sort by",
    more: "Show more",
    moreFailed: "The rest could not be loaded. Please try again.",
    nothing: "Nothing matches this search",
    nothingText: "Try fewer filters or another word.",
  },
  tr: {
    search: "Ara",
    filters: "Filtreler",
    chosen: "Seçilen filtreler",
    remove: (label: string) => `Kaldır: ${label}`,
    clear: "Hepsini temizle",
    clearShort: "Temizle",
    show: "Sonuçları göster",
    searching: "Aranıyor…",
    sort: "Sırala",
    more: "Daha fazla göster",
    moreFailed: "Devamı yüklenemedi. Lütfen yeniden deneyin.",
    nothing: "Bu aramaya uyan sonuç yok",
    nothingText: "Daha az filtreyle ya da başka bir kelimeyle deneyin.",
  },
};

/** One thing somebody looks for, with a way to stop looking for it. */
export type ChosenFilter = { label: string; remove: () => void };

export type SortOrder = {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
};

/**
 * The pages that search a public list: one field, the filters in a window of
 * their own, and the results right below.
 */
export function SearchPage<Entry>({
  title,
  actions,
  placeholder,
  query,
  onSearch,
  chosen,
  onClear,
  onOpenFilters,
  list,
  count,
  sort,
  empty,
  below,
  keyOf,
  children,
}: {
  title: string;
  actions?: ReactNode;
  placeholder: string;
  query: string;
  onSearch: (query: string) => void;
  chosen: ChosenFilter[];
  onClear: () => void;
  onOpenFilters: () => void;
  list: SearchList<Entry>;
  /** How many there are, in words. */
  count: (total: number) => string;
  sort?: SortOrder;
  /** Shown when there is nothing at all, whatever is looked for. */
  empty: ReactNode;
  /** What follows the results. */
  below?: ReactNode;
  keyOf: (entry: Entry) => string;
  children: (entry: Entry) => ReactNode;
}) {
  const c = copy[useLanguage().language];
  const found = list.state === "ready" && list.entries.length > 0;
  return (
    <>
      <Page step="ready">
        <PageHeader title={title} actions={actions} />
        <SearchBar
          placeholder={placeholder}
          query={query}
          number={chosen.length}
          onSearch={onSearch}
          onOpenFilters={onOpenFilters}
        />
        {chosen.length ? (
          <ul className={styles.chosen} aria-label={c.chosen}>
            {chosen.map((filter) => (
              <li key={filter.label}>
                <button
                  type="button"
                  aria-label={c.remove(filter.label)}
                  onClick={filter.remove}
                >
                  {filter.label}
                  <X aria-hidden />
                </button>
              </li>
            ))}
            <li>
              <TextButton onClick={onClear}>{c.clear}</TextButton>
            </li>
          </ul>
        ) : null}
        <div className={styles.head}>
          <h2>
            <span role="status">
              {list.state === "loading" || list.searching
                ? c.searching
                : list.state === "ready"
                  ? count(list.total)
                  : ""}
            </span>
          </h2>
          {found && sort ? (
            <select
              data-plain
              aria-label={c.sort}
              value={sort.value}
              onChange={(event) => sort.onChange(event.target.value)}
            >
              {sort.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        {list.state === "error" ? (
          <ErrorState onRetry={list.retry} />
        ) : list.state === "loading" ? (
          <WaitingResults />
        ) : found ? (
          <ul className={styles.results} aria-busy={list.searching}>
            {list.entries.map((entry) => (
              <li key={keyOf(entry)}>{children(entry)}</li>
            ))}
          </ul>
        ) : list.searching ? null : chosen.length || query ? (
          <EmptyState
            icon={SearchX}
            title={c.nothing}
            action={<Button onClick={onClear}>{c.clear}</Button>}
          >
            {c.nothingText}
          </EmptyState>
        ) : (
          empty
        )}
        {list.hasMore && !list.searching ? (
          <div className={styles.more}>
            <Button pending={list.more === "loading"} onClick={list.showMore}>
              {c.more}
            </Button>
            {list.more === "failed" ? <p role="alert">{c.moreFailed}</p> : null}
          </div>
        ) : null}
        {below}
      </Page>
      <PublicFooter />
    </>
  );
}

/** The same page while the server looks for the first results. */
export function WaitingSearchPage({
  title,
  placeholder,
}: {
  title: string;
  placeholder: string;
}) {
  const c = copy[useLanguage().language];
  return (
    <Page step="waiting" busy>
      <PageHeader title={title} />
      {/* What is typed here would be lost in a moment. */}
      <div inert>
        <SearchBar placeholder={placeholder} query="" number={0} />
      </div>
      <div className={styles.head}>
        <h2>
          <span role="status">{c.searching}</span>
        </h2>
      </div>
      <WaitingResults />
    </Page>
  );
}

function WaitingResults() {
  return (
    <ul className={styles.results} aria-hidden>
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index}>
          <WaitingCard />
        </li>
      ))}
    </ul>
  );
}

function SearchBar({
  placeholder,
  query,
  number,
  onSearch = nothing,
  onOpenFilters = nothing,
}: {
  placeholder: string;
  query: string;
  /** How many filters are chosen. */
  number: number;
  onSearch?: (query: string) => void;
  onOpenFilters?: () => void;
}) {
  const c = copy[useLanguage().language];
  return (
    <div className={styles.bar}>
      <SearchField label={placeholder} query={query} onSearch={onSearch} />
      <button
        type="button"
        className={styles.filters}
        aria-haspopup="dialog"
        onClick={onOpenFilters}
      >
        <SlidersHorizontal aria-hidden />
        <span className={styles.filtersText}>{c.filters}</span>
        {number ? <span className={styles.number}>{number}</span> : null}
      </button>
    </div>
  );
}

const nothing = () => undefined;

function SearchField({
  label,
  query,
  onSearch,
}: {
  label: string;
  query: string;
  onSearch: (query: string) => void;
}) {
  const c = copy[useLanguage().language];
  const [text, setText] = useState(query);
  const [sent, setSent] = useState(query);
  if (query !== sent) {
    // What was typed gives way when the search changes elsewhere.
    setSent(query);
    setText(query);
  }
  return (
    <form
      role="search"
      className={styles.field}
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(text.trim());
        // Puts the keyboard of a phone away, so that the results are seen.
        event.currentTarget.querySelector("input")?.blur();
      }}
    >
      <SearchInput
        label={label}
        value={text}
        onChange={(next) => {
          setText(next);
          // The little cross in the field takes the word away at once.
          if (!next && query) onSearch("");
        }}
      />
      <Button type="submit" tone="primary">
        {c.search}
      </Button>
    </form>
  );
}

/** The window with all filters. Nothing changes below until it is sent. */
export function FilterDialog({
  onClear,
  onApply,
  onClose,
  children,
}: {
  onClear: () => void;
  onApply: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const c = copy[useLanguage().language];
  return (
    <Dialog
      title={c.filters}
      onClose={onClose}
      onSubmit={onApply}
      footer={
        <>
          <Button tone="quiet" onClick={onClear}>
            {c.clearShort}
          </Button>
          <Button type="submit" tone="primary">
            {c.show}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
