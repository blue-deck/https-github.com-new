"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  presentImoCrewListDraft,
  type ImoCrewListDraft,
} from "../../../../lib/imoCrewList";
import { memberApi, MemberApiError, wasRefused } from "../../../../lib/memberApi";

export type LoadedCrewList = {
  /** Filled in from the yacht and the people on board right now. */
  current: ImoCrewListDraft;
  /** What the captain last had on the page. */
  saved: ImoCrewListDraft | null;
  revision: number;
};

type SaveProblem = "offline" | "changed" | "refused";

const pauseMilliseconds = 1_000;
const retryMilliseconds = 15_000;

/**
 * Holds the crew list the captain is working on and saves it by itself, a
 * moment after the last change and at once when the page is left.
 */
export function useSavedCrewList({
  path,
  loaded,
  onSaved,
}: {
  path: string;
  loaded: LoadedCrewList;
  onSaved: (draft: ImoCrewListDraft, revision: number) => void;
}) {
  const [draft, setDraft] = useState(() => startingDraft(loaded));
  const [stored, setStored] = useState({ draft, revision: loaded.revision });
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const unsaved = draft !== stored.draft;

  // Another device was faster and nothing is waiting here: show its list.
  if (!unsaved && loaded.revision > stored.revision) {
    const newer = startingDraft(loaded);
    setDraft(newer);
    setStored({ draft: newer, revision: loaded.revision });
    setProblem(null);
  }

  const latest = useRef({ draft, stored, onSaved });
  const running = useRef(false);
  const stopped = useRef(false);
  // Sent without an answer, so nobody knows whether it was saved. It goes
  // first the next time: BlueDeck recognises it, but not a later version.
  const unanswered = useRef<ImoCrewListDraft | null>(null);
  useEffect(() => {
    latest.current = { draft, stored, onSaved };
    stopped.current = problem === "changed";
  }, [draft, stored, onSaved, problem]);

  const save = useCallback(async () => {
    if (running.current || stopped.current) return;
    running.current = true;
    try {
      while (latest.current.draft !== latest.current.stored.draft) {
        const next = unanswered.current || latest.current.draft;
        unanswered.current = next;
        const answer = await memberApi<{ revision: number }>(path, {
          method: "PUT",
          body: { draft: next, revision: latest.current.stored.revision },
        });
        unanswered.current = null;
        latest.current.stored = { draft: next, revision: answer.revision };
        setStored(latest.current.stored);
        setProblem(null);
        latest.current.onSaved(next, answer.revision);
      }
    } catch (error) {
      if (wasRefused(error)) unanswered.current = null;
      setProblem(problemOf(error));
    } finally {
      running.current = false;
    }
  }, [path]);

  useEffect(() => {
    if (!unsaved) return;
    const timer = window.setTimeout(() => void save(), pauseMilliseconds);
    return () => window.clearTimeout(timer);
  }, [draft, unsaved, save]);

  useEffect(() => {
    if (problem !== "offline") return;
    const retry = () => void save();
    const timer = window.setInterval(retry, retryMilliseconds);
    window.addEventListener("online", retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", retry);
    };
  }, [problem, save]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void save();
    };
    const onClose = (event: BeforeUnloadEvent) => {
      if (latest.current.draft !== latest.current.stored.draft) {
        event.preventDefault();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onClose);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onClose);
      void save();
    };
  }, [save]);

  return {
    draft,
    change: setDraft,
    unsaved,
    problem: unsaved ? problem : null,
    neverSaved: stored.revision === 0,
    /** Gives up what is unsaved here, so that the newer list can take over. */
    giveUp: () => {
      unanswered.current = null;
      setDraft(stored.draft);
      setProblem(null);
    },
  };
}

function problemOf(error: unknown): SaveProblem {
  if (!(error instanceof MemberApiError)) return "offline";
  if (error.code === "list_changed") return "changed";
  // Too many attempts are over in a while, so that one is tried again.
  return wasRefused(error) && error.status !== 429 ? "refused" : "offline";
}

function startingDraft(loaded: LoadedCrewList) {
  return presentImoCrewListDraft(loaded.saved || loaded.current);
}
