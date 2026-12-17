"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Ban, Clock, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import {
  employerAccessNoteLimit,
  employerRoles,
  isEmployerAccessStatus,
  isEmployerRole,
  type EmployerAccessStatus,
  type EmployerRole,
} from "../lib/employerAccess";
import { supabase } from "../lib/supabase";
import { useLanguage } from "./LanguageProvider";

export type HiringAccessState =
  | { kind: "loading" }
  // The invitation form stays available; the server still enforces access.
  | { kind: "open" }
  | { kind: "request"; status: "none" | Exclude<EmployerAccessStatus, "verified"> };

const copy = {
  en: {
    loading: "Checking hiring access…",
    noneTitle: "Request hiring access first",
    noneText: "BlueDeck verifies each yacht once before its captain can invite crew. Send the request here; invitations open as soon as it is approved.",
    pendingTitle: "Your request is under review",
    pendingText: "BlueDeck is reviewing hiring access for this yacht. The invitation form opens here after approval.",
    rejectedTitle: "Your request was not approved",
    rejectedText: "Update your details and send the request again, or contact BlueDeck support for help.",
    suspendedTitle: "Hiring access is suspended",
    suspendedText: "Contact BlueDeck support to restore invitations for this yacht.",
    role: "Your relationship to this yacht",
    selectRole: "Select",
    owner: "Owner",
    captain: "Captain",
    management: "Yacht management",
    note: "Note for BlueDeck (optional)",
    notePlaceholder: "Anything that helps us verify your role on board",
    send: "Request hiring access",
    sending: "Sending request…",
    refresh: "Refresh status",
    contact: "Contact support",
    error: "Your request could not be sent. Please try again.",
    changed: "This request has changed. The latest status is shown.",
    limited: "Too many attempts. Please wait a while and try again.",
  },
  tr: {
    loading: "İşe alım erişimi kontrol ediliyor…",
    noneTitle: "Önce işe alım erişimi isteyin",
    noneText: "BlueDeck, kaptan mürettebat davet etmeden önce her yatı bir kez doğrular. İsteği buradan gönderin; onaylanınca davet formu açılır.",
    pendingTitle: "İsteğiniz inceleniyor",
    pendingText: "BlueDeck bu yatın işe alım erişimini inceliyor. Onaylandığında davet formu burada açılacak.",
    rejectedTitle: "İsteğiniz onaylanmadı",
    rejectedText: "Bilgilerinizi güncelleyip isteği yeniden gönderin veya BlueDeck destek ekibinden yardım alın.",
    suspendedTitle: "İşe alım erişimi askıya alındı",
    suspendedText: "Bu yat için davetleri yeniden açmak üzere BlueDeck destek ekibiyle iletişime geçin.",
    role: "Bu yatla ilişkiniz",
    selectRole: "Seçin",
    owner: "Yat sahibi",
    captain: "Kaptan",
    management: "Yat yönetimi",
    note: "BlueDeck için not (isteğe bağlı)",
    notePlaceholder: "Yattaki görevinizi doğrulamamıza yardımcı olacak bilgiler",
    send: "İşe alım erişimi iste",
    sending: "İstek gönderiliyor…",
    refresh: "Durumu yenile",
    contact: "Destekle iletişime geç",
    error: "İsteğiniz gönderilemedi. Lütfen tekrar deneyin.",
    changed: "Bu isteğin durumu değişmiş. Güncel durum gösteriliyor.",
    limited: "Çok fazla deneme yapıldı. Lütfen bir süre bekleyip tekrar deneyin.",
  },
} as const;

export function resolveHiringAccess(payload: unknown, yachtId: string): HiringAccessState {
  const yachts = isRecord(payload) && Array.isArray(payload.yachts) ? payload.yachts : [];
  const yacht = yachts.find((item) => isRecord(item) && item.id === yachtId);
  // Only the registered yacht account can request access.
  if (!isRecord(yacht)) return { kind: "open" };
  return accessState(yacht.access);
}

function accessState(access: unknown): HiringAccessState {
  if (!isRecord(access)) return { kind: "request", status: "none" };
  if (!isEmployerAccessStatus(access.status) || access.status === "verified") return { kind: "open" };
  return { kind: "request", status: access.status };
}

export default function HiringAccessGate({ yachtId, children }: { yachtId: string; children: ReactNode }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [state, setState] = useState<HiringAccessState>({ kind: "loading" });
  const [role, setRole] = useState<EmployerRole | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await requestHiringAccess({ signal });
      const payload: unknown = await response.json().catch(() => null);
      if (signal?.aborted) return;
      if (!response.ok || !isRecord(payload) || payload.ok !== true) throw new Error("hiring_access_unavailable");
      setState(resolveHiringAccess(payload, yachtId));
      const accountRole = payload.accountRole;
      if (isEmployerRole(accountRole)) setRole((current) => current || accountRole);
    } catch {
      // Keep a known status on a failed refresh; otherwise fall back to the form.
      if (!signal?.aborted) setState((current) => current.kind === "loading" ? { kind: "open" } : current);
    }
  }, [yachtId]);

  useEffect(() => {
    const controller = new AbortController();
    setState({ kind: "loading" });
    setMessage("");
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function refresh() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    await load();
    setBusy(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !role) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await requestHiringAccess({
        method: "POST",
        body: JSON.stringify({ yachtId, role, note: note.trim() }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (response.ok && isRecord(payload) && payload.ok === true) {
        setState(accessState(payload.access));
        setNote("");
      } else if (response.status === 409) {
        await load();
        setMessage(c.changed);
      } else {
        setMessage(response.status === 429 ? c.limited : c.error);
      }
    } catch {
      setMessage(c.error);
    } finally {
      setBusy(false);
    }
  }

  if (state.kind === "open") return <>{children}</>;
  return (
    <HiringAccessPanel
      state={state}
      language={language}
      role={role}
      note={note}
      busy={busy}
      message={message}
      onRoleChange={setRole}
      onNoteChange={setNote}
      onSubmit={submit}
      onRefresh={() => void refresh()}
    />
  );
}

export function HiringAccessPanel({
  state, language, role, note, busy, message, onRoleChange, onNoteChange, onSubmit, onRefresh,
}: {
  state: Exclude<HiringAccessState, { kind: "open" }>;
  language: "en" | "tr";
  role: EmployerRole | "";
  note: string;
  busy: boolean;
  message: string;
  onRoleChange: (role: EmployerRole | "") => void;
  onNoteChange: (note: string) => void;
  onSubmit: (event: FormEvent) => void;
  onRefresh: () => void;
}) {
  const c = copy[language];
  if (state.kind === "loading") {
    return (
      <p data-i18n-ignore role="status" className="mt-6 flex items-center gap-3 rounded-[26px] border border-slate-200 bg-slate-50/70 p-6 text-sm font-semibold text-slate-600">
        <LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />
        {c.loading}
      </p>
    );
  }

  const { status } = state;
  const canRequest = status === "none" || status === "rejected";
  const Icon = status === "pending" ? Clock : status === "suspended" ? Ban : ShieldCheck;
  const fieldClass = "mt-2 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-base font-semibold text-slate-950 outline-none placeholder:text-slate-400 focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100";
  const labelClass = "text-sm font-bold text-slate-700";

  return (
    <div data-i18n-ignore data-hiring-access={status} className="mt-6 rounded-[26px] border border-slate-200 bg-slate-50/70 p-4 sm:p-6">
      <div className="flex items-start gap-4">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${canRequest ? "bg-cyan-50 text-cyan-800" : "bg-amber-50 text-amber-800"}`}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0" aria-live="polite">
          <h3 className="text-xl font-black text-slate-950">{c[`${status}Title`]}</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">{c[`${status}Text`]}</p>
        </div>
      </div>

      {canRequest ? (
        <form className="mt-5 grid gap-4" onSubmit={onSubmit}>
          <label className="block">
            <span className={labelClass}>{c.role}</span>
            <select
              required
              value={role}
              disabled={busy}
              onChange={(event) => onRoleChange(isEmployerRole(event.target.value) ? event.target.value : "")}
              className={fieldClass}
            >
              <option value="">{c.selectRole}</option>
              {employerRoles.map((item) => <option key={item} value={item}>{c[item]}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>{c.note}</span>
            <textarea
              value={note}
              disabled={busy}
              maxLength={employerAccessNoteLimit}
              placeholder={c.notePlaceholder}
              onChange={(event) => onNoteChange(event.target.value)}
              className={`${fieldClass} min-h-24`}
            />
          </label>
          <button
            type="submit"
            disabled={busy || !role}
            className="bd-primary-action bd-focus flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-slate-950 px-7 py-4 text-base font-black text-white transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto sm:justify-self-start"
          >
            {busy ? c.sending : c.send}
          </button>
        </form>
      ) : status === "pending" ? (
        <button type="button" onClick={onRefresh} disabled={busy} className="bd-focus mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-black text-slate-900 transition hover:bg-slate-100 disabled:opacity-45">
          <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
          {c.refresh}
        </button>
      ) : null}
      {status === "rejected" || status === "suspended" ? (
        <Link href="/contact" className="bd-focus mt-5 inline-flex min-h-12 items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-black text-slate-900 transition hover:bg-slate-100">{c.contact}</Link>
      ) : null}

      {message ? <p role="alert" className="mt-4 text-sm font-semibold text-rose-700">{message}</p> : null}
    </div>
  );
}

async function requestHiringAccess(init: RequestInit) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("session_required");
  return fetch("/api/employer-access", {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
