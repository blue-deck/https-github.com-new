"use client";

import { useEffect, useState } from "react";
import { useAccountAccess } from "./accountAccess";
import { memberListHeaders } from "./memberListHeaders";

/** A part of a list that the server searches through. */
export type SearchPage<Entry> = {
  entries: Entry[];
  total: number;
  /** Where the next part begins; null at the end. */
  cursor: string | null;
};

/** What came with the page: the beginning of a list, the same for everyone. */
export type FirstSearchPage<Entry> = {
  search: string;
  page: SearchPage<Entry>;
};

type Shown<Entry> = SearchPage<Entry> & {
  search: string;
  /** Who asked for what. Empty when it has to be asked for again. */
  of: string;
};

// Whoever looks at an entry and comes back finds the list as it was left, with
// everything that had been added below.
const left = new Map<string, Shown<unknown> & { at: number }>();
const mostLeft = 6;
const seen = new WeakMap<object, number>();
const freshFor = 10 * 60 * 1000;

class SearchRefused extends Error {
  constructor(readonly status: number) {
    super("search_refused");
  }
}

/**
 * A public list with a search, for the pages Find Jobs and Find Crew. The
 * server delivers the first part with the page. What is asked for later comes
 * from `address`; members get it in their own name, without people they block.
 */
export function useSearchList<Entry>({
  address,
  search,
  first,
  read,
}: {
  address: string;
  /** What is looked for, as it stands in the address of the page. */
  search: string;
  /** Missing when the server could not get it. */
  first: FirstSearchPage<Entry> | null;
  /** Finds the entries in an answer; null when it is not one. */
  read: (answer: unknown) => SearchPage<Entry> | null;
}) {
  const account = useAccountAccess();
  const asMember = account.status === "ready";
  const wanted = mark(address, account.userId, search);
  const [shown, setShown] = useState<Shown<Entry> | null>(
    () => leftList<Entry>(wanted) ?? firstList(address, search, first),
  );
  const [round, setRound] = useState(0);
  const [failed, setFailed] = useState("");
  const [more, setMore] = useState<"" | "loading" | "failed">("");

  const attempt = `${round} ${wanted}`;
  const fits = shown?.search === search;
  const upToDate = shown?.of === wanted;

  useEffect(() => {
    if (upToDate) return;
    const request = new AbortController();
    ask(address, search, "", asMember, read, request.signal).then(
      (page) => {
        if (!request.signal.aborted) {
          setShown({ ...page, search, of: wanted });
          setMore("");
        }
      },
      () => {
        // The list that is there stays when only its second look fails.
        if (!request.signal.aborted && !fits) setFailed(attempt);
      },
    );
    return () => request.abort();
  }, [address, asMember, attempt, fits, read, search, upToDate, wanted]);

  useEffect(() => {
    if (!shown?.of) return;
    left.delete(shown.of);
    left.set(shown.of, { ...shown, at: Date.now() });
    if (left.size > mostLeft) left.delete(left.keys().next().value as string);
  }, [shown]);

  async function showMore() {
    if (!shown?.cursor || !fits || more === "loading") return;
    const { cursor, of } = shown;
    setMore("loading");
    try {
      const page = await ask(address, search, cursor, asMember, read);
      setShown((current) =>
        current?.of === of && current.cursor === cursor
          ? {
              ...current,
              entries: [...current.entries, ...page.entries],
              total: page.total,
              cursor: page.cursor,
            }
          : current,
      );
      setMore("");
    } catch (error) {
      // The list has changed since its first part was sent: begin again.
      const changed = error instanceof SearchRefused && error.status === 400;
      if (changed) setShown((current) => current && { ...current, of: "" });
      setMore(changed ? "" : "failed");
    }
  }

  return {
    entries: shown?.entries ?? [],
    total: shown?.total ?? 0,
    state: (failed === attempt ? "error" : shown ? "ready" : "loading") as
      "error" | "loading" | "ready",
    /** The entries still belong to what was looked for before. */
    searching: Boolean(shown) && !fits && failed !== attempt,
    hasMore: Boolean(shown?.cursor) && fits,
    more,
    showMore: () => void showMore(),
    retry: () => setRound((current) => current + 1),
  };
}

export type SearchList<Entry> = ReturnType<typeof useSearchList<Entry>>;

function mark(address: string, userId: string, search: string) {
  return `${address} ${userId || "everyone"} ${search}`;
}

function leftList<Entry>(wanted: string) {
  const list = left.get(wanted);
  return list && Date.now() - list.at < freshFor
    ? (list as Shown<Entry>)
    : null;
}

function firstList<Entry>(
  address: string,
  search: string,
  first: FirstSearchPage<Entry> | null,
): Shown<Entry> | null {
  if (first?.search !== search) return null;
  // Going back can bring a page as it was delivered long ago.
  const since = seen.get(first) ?? Date.now();
  seen.set(first, since);
  const fresh = Date.now() - since < freshFor;
  return { ...first.page, search, of: fresh ? mark(address, "", search) : "" };
}

async function ask<Entry>(
  address: string,
  search: string,
  cursor: string,
  asMember: boolean,
  read: (answer: unknown) => SearchPage<Entry> | null,
  signal?: AbortSignal,
) {
  const query = [search, cursor && `cursor=${encodeURIComponent(cursor)}`]
    .filter(Boolean)
    .join("&");
  const response = await fetch(query ? `${address}?${query}` : address, {
    cache: "no-store",
    headers: await memberListHeaders(asMember),
    signal,
  });
  if (!response.ok) throw new SearchRefused(response.status);
  const page = read(await response.json());
  if (!page) throw new Error("search_answer_unknown");
  return page;
}
