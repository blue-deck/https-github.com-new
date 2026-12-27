"use client";

import Link from "next/link";
import { LoaderCircle, LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "../components/LanguageProvider";
import {
  crewCvApiPath,
  crewCvRedirectPath,
  interpretCrewCvResponse,
  isPrivateCrewCvMediaUrl,
  type CrewCvResult,
  type CrewCvView,
} from "../lib/crewCvClient";
import { supabase } from "../lib/supabase";

export async function crewCvAuthorization() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token || "";
    return token ? `Bearer ${token}` : "";
  } catch {
    return "";
  }
}

export async function requestCrewCv<T>(
  crewId: string,
  view: CrewCvView,
  authorization: string,
): Promise<CrewCvResult<T>> {
  if (!authorization) return { kind: "signup" };
  try {
    const response = await fetch(crewCvApiPath(crewId, view), {
      headers: { Authorization: authorization },
      cache: "no-store",
      credentials: "same-origin",
    });
    const body = await response.json().catch(() => null);
    return interpretCrewCvResponse<T>(response.status, body);
  } catch {
    return { kind: "error" };
  }
}

export type CrewCvState<T> =
  | { kind: "loading" }
  | { kind: "redirecting" }
  | { kind: "not_found" }
  | { kind: "error" }
  | { kind: "ready"; data: T; authorization: string };

// The page shell holds no personal data. It asks the API with the visitor's
// session and either renders what the server released or leaves the page.
export function useCrewCv<T>(crewId: string, view: "cv" | "gallery") {
  const [state, setState] = useState<CrewCvState<T>>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    void (async () => {
      const authorization = await crewCvAuthorization();
      const result = await requestCrewCv<T>(crewId, view, authorization);
      if (!active) return;
      const redirect = crewCvRedirectPath(result, crewId);
      if (redirect) {
        setState({ kind: "redirecting" });
        window.location.replace(redirect);
        return;
      }
      if (result.kind === "ready") {
        setState({ kind: "ready", data: result.data, authorization });
      } else {
        setState({ kind: result.kind === "not_found" ? "not_found" : "error" });
      }
    })();
    return () => {
      active = false;
    };
  }, [crewId, view]);

  return state;
}

// <img> cannot send a Bearer token, so CV-only photos are fetched with the
// session and shown from a short-lived in-memory object URL.
export function usePrivateCrewMedia(sources: string[], authorization: string) {
  const sourceKey = Array.from(new Set(sources.filter(isPrivateCrewCvMediaUrl))).join("\n");
  const [resolved, setResolved] = useState<{ key: string; urls: Record<string, string> }>({
    key: "",
    urls: {},
  });

  useEffect(() => {
    const queue = sourceKey ? sourceKey.split("\n") : [];
    if (!authorization || queue.length === 0) return;
    const controller = new AbortController();
    const created: string[] = [];
    let active = true;

    async function worker() {
      while (active && queue.length > 0) {
        const source = queue.shift() as string;
        try {
          const response = await fetch(source, {
            headers: { Authorization: authorization },
            cache: "no-store",
            signal: controller.signal,
          });
          if (!response.ok) continue;
          const blob = await response.blob();
          if (!active) return;
          const url = URL.createObjectURL(blob);
          created.push(url);
          setResolved((current) => ({
            key: sourceKey,
            urls: { ...(current.key === sourceKey ? current.urls : {}), [source]: url },
          }));
        } catch {
          // A missing photo falls back to the placeholder.
        }
      }
    }

    void Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
    return () => {
      active = false;
      controller.abort();
      for (const url of created) URL.revokeObjectURL(url);
    };
  }, [sourceKey, authorization]);

  return (source: string) =>
    isPrivateCrewCvMediaUrl(source)
      ? resolved.key === sourceKey
        ? resolved.urls[source] || ""
        : ""
      : source;
}

const statusCopy = {
  en: {
    checking: "Checking access…",
    notFound: "This Crew Portal / CV is not available.",
    error: "The Crew Portal / CV could not be loaded. Please try again.",
    back: "Back to Find Crew",
  },
  tr: {
    checking: "Erişim kontrol ediliyor…",
    notFound: "Bu Crew Portal / CV kullanılamıyor.",
    error: "Crew Portal / CV yüklenemedi. Lütfen yeniden deneyin.",
    back: "Find Crew’a dön",
  },
} as const;

export function CrewCvStatus({ state }: { state: CrewCvState<unknown> }) {
  const { language } = useLanguage();
  const copy = statusCopy[language === "tr" ? "tr" : "en"];
  const waiting = state.kind === "loading" || state.kind === "redirecting";

  return (
    <main
      className="flex min-h-screen items-center justify-center bg-[#eef5f6] px-4 py-10 text-[#06111f]"
      data-i18n-ignore
    >
      <div
        role={waiting ? "status" : "alert"}
        className="w-full max-w-md rounded-2xl border border-[#c7d9df] bg-white p-6 text-center shadow-xl shadow-slate-950/5"
      >
        {waiting ? (
          <LoaderCircle className="mx-auto h-7 w-7 animate-spin text-[#2d7482]" aria-hidden="true" />
        ) : (
          <LockKeyhole className="mx-auto h-7 w-7 text-[#2d7482]" aria-hidden="true" />
        )}
        <p className="mt-4 text-base font-black">
          {waiting ? copy.checking : state.kind === "not_found" ? copy.notFound : copy.error}
        </p>
        {!waiting && (
          <Link
            href="/find-crew"
            className="bd-focus mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#071631] px-5 text-sm font-black text-white"
          >
            {copy.back}
          </Link>
        )}
      </div>
    </main>
  );
}
