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
// When a page brought its first part. Going back brings the same one again.
const brought = new WeakMap<object, number>();
const freshFor = 10 * 60 * 1000;
const isFresh = (since: number) => Date.now() - since < freshFor;

/** After a block nobody comes back to a list that still shows the person. */
export function forgetLists() {
  left.clear();
}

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
    () =>
      newlyBrought(address, search, first) ??
      leftList<Entry>(wanted) ??
      fromPage(address, search, first),
  );
  const [round, setRound] = useState(0);
  const [page, setPage] = useState(first);
  if (page !== first) {
    // The page itself was opened once more, for example from the menu.
    setPage(first);
    setRound(round + 1);
    const newest = newlyBrought(address, search, first);
    if (newest) setShown(newest);
  }

  const attempt = `${round} ${wanted}`;
  const [tried, setTried] = useState(attempt);
  const [failed, setFailed] = useState(false);
  if (tried !== attempt) {
    setTried(attempt);
    setFailed(false);
  }
  // What became of the wish to see more of a list, and only of that one.
  const [rest, setRest] = useState<{
    list: Shown<Entry>;
    state: "loading" | "failed";
  } | null>(null);
  const more = rest && rest.list === shown ? rest.state : "";

  const fits = shown?.search === search;
  const upToDate = shown?.of === wanted;

  useEffect(() => {
    if (first && !brought.has(first)) brought.set(first, Date.now());
  }, [first]);

  useEffect(() => {
    if (upToDate) return;
    const request = new AbortController();
    ask(address, search, "", asMember, read, request.signal).then(
      (answer) => {
        if (!request.signal.aborted) {
          setShown({ ...answer, search, of: wanted });
        }
      },
      () => {
        // The list that is there stays when only its second look fails.
        if (!request.signal.aborted && !fits) setFailed(true);
      },
    );
    return () => request.abort();
  }, [address, asMember, attempt, fits, read, search, upToDate, wanted]);

  useEffect(() => {
    if (!shown?.of) return;
    const keep = () => {
      left.delete(shown.of);
      left.set(shown.of, { ...shown, at: Date.now() });
      if (left.size > mostLeft) left.delete(left.keys().next().value as string);
    };
    keep();
    // It gets old from the moment somebody leaves it, however long they read.
    return keep;
  }, [shown]);

  async function showMore() {
    const list = shown;
    if (!list?.cursor || !fits || more === "loading") return;
    setRest({ list, state: "loading" });
    try {
      const answer = await ask(address, search, list.cursor, asMember, read);
      const longer = {
        ...list,
        ...answer,
        entries: [...list.entries, ...answer.entries],
      };
      setShown((current) => (current === list ? longer : current));
    } catch (error) {
      if (error instanceof SearchRefused && error.status === 400) {
        await beginAgain(list);
      } else restFailed(list);
    }
  }

  /** The list has changed since its first part was sent. */
  async function beginAgain(list: Shown<Entry>) {
    try {
      const answer = await ask(address, search, "", asMember, read);
      const newest = { ...answer, search, of: wanted };
      setShown((current) => (current === list ? newest : current));
    } catch {
      restFailed(list);
    }
  }

  function restFailed(list: Shown<Entry>) {
    setRest((current) =>
      current?.list === list ? { list, state: "failed" } : current,
    );
  }

  return {
    entries: shown?.entries ?? [],
    total: shown?.total ?? 0,
    state: (failed ? "error" : shown ? "ready" : "loading") as
      "error" | "loading" | "ready",
    /** The entries still belong to what was looked for before. */
    searching: Boolean(shown) && !fits && !failed,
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

/** What the server has put into the page just now. */
function newlyBrought<Entry>(
  address: string,
  search: string,
  first: FirstSearchPage<Entry> | null,
) {
  return first && !brought.has(first) ? fromPage(address, search, first) : null;
}

function leftList<Entry>(wanted: string) {
  const list = left.get(wanted);
  return list && isFresh(list.at) ? (list as Shown<Entry>) : null;
}

/** The first part of the page, however long ago it was sent. */
function fromPage<Entry>(
  address: string,
  search: string,
  first: FirstSearchPage<Entry> | null,
): Shown<Entry> | null {
  if (first?.search !== search) return null;
  const fresh = isFresh(brought.get(first) ?? Date.now());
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
