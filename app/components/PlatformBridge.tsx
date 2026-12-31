"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { askApp, isInApp } from "../lib/appShell";
import { clearLegacySensitiveClientStorage } from "../lib/clientStorageSecurity";
import { formatMoment } from "../lib/dates";
import { keepPage, tidyCopies } from "../lib/deviceCopies";
import { isInstalledApp } from "../lib/deviceKind";
import { askToLogIn, confirmShownData, useAgeOfScreen } from "../lib/memberApi";
import { isMemberPage } from "../lib/memberPages";
import { isSaving } from "../lib/saving";
import { useSignedInUser } from "../lib/signedInUser";
import { resumeSending } from "../[lang]/messages/outbox";
import { tidyUnsent } from "../[lang]/messages/unsent";
import { useSitePath } from "../lib/useSitePath";
import { useLanguage } from "./LanguageProvider";

const copy = {
  en: {
    offline: "Offline",
    slow: "Weak connection",
    fault: "Cannot be updated right now",
    updated: (moment: string) => `Last updated: ${moment}`,
    wait: "You can go on once you are connected again.",
  },
  tr: {
    offline: "Çevrimdışı",
    slow: "Bağlantı zayıf",
    fault: "Şu an güncellenemiyor",
    updated: (moment: string) => `Son güncelleme: ${moment}`,
    wait: "Bağlantı gelince devam edebilirsiniz.",
  },
} as const;

/** What the page itself needs comes first. */
const beforeKeeping = 4_000;
const betweenAttempts = 30_000;

/** Between BlueDeck and the device: the connection, and what stays here. */
export function PlatformBridge() {
  const pathname = useSitePath();
  const userId = useSignedInUser();
  const forMembers = isMemberPage(pathname);
  const sends = Boolean(userId) && forMembers;
  const mustLogIn = userId === "" && forMembers;

  useEffect(() => {
    clearLegacySensitiveClientStorage();
    registerServiceWorker().catch((error) => {
      console.warn("BlueDeck could not prepare for being offline.", error);
    });
    const worker = navigator.serviceWorker;
    const answer = ({ data, ports }: MessageEvent) => {
      if (data?.type === "saving") ports[0]?.postMessage(isSaving());
    };
    worker?.addEventListener("message", answer);
    return () => worker?.removeEventListener("message", answer);
  }, []);

  useEffect(() => {
    // A session can also end on the server or in another window.
    if (mustLogIn) askToLogIn();
  }, [mustLogIn]);

  useEffect(() => {
    // The app takes its picture away from in front of the page, but not only
    // to show how this one gives way to the login.
    if (userId === null || mustLogIn || !isInApp()) return;
    const stand = () => void askApp("ready").catch(() => {});
    stand();
    // Back from the memory of the phone a page does not begin anew.
    window.addEventListener("pageshow", stand);
    return () => window.removeEventListener("pageshow", stand);
  }, [userId, mustLogIn]);

  useEffect(() => {
    if (userId === null) return;
    // At the start and whenever somebody signs in or out.
    void tidyCopies().catch(() => {});
    tidyUnsent(userId);
  }, [userId]);

  useEffect(() => {
    if (!sends) return;
    const resume = () => {
      if (document.visibilityState === "visible") resumeSending();
    };
    resume();
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [sends]);

  useEffect(() => {
    if (!userId) return;
    const timer = window.setTimeout(() => {
      void keepPage(userId, pathname).catch(() => {});
    }, beforeKeeping);
    return () => window.clearTimeout(timer);
  }, [userId, pathname]);

  useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)");
    const show = () => {
      document.documentElement.dataset.displayMode =
        isInstalledApp() || (navigator as IosNavigator).standalone
          ? "standalone"
          : "browser";
    };
    show();
    installed.addEventListener("change", show);
    return () => installed.removeEventListener("change", show);
  }, []);

  return <ConnectionNote />;
}

type IosNavigator = Navigator & { standalone?: boolean };

/** Says when the page shows what was known earlier. */
function ConnectionNote() {
  const { language } = useLanguage();
  const c = copy[language];
  const online = useSyncExternalStore(
    watchConnection,
    () => navigator.onLine !== false,
    () => true,
  );
  const { loadedAt, unconfirmedSince, isFault } = useAgeOfScreen();
  const waiting = online && unconfirmedSince > 0;

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(confirmShownData, betweenAttempts);
    return () => window.clearInterval(timer);
  }, [waiting]);

  if (online && !waiting) return null;
  const since = online ? unconfirmedSince : loadedAt;
  return (
    <div className="bd-network-banner" role="status">
      <WifiOff aria-hidden />
      <p>
        <strong>{!online ? c.offline : isFault ? c.fault : c.slow}</strong>{" "}
        {since
          ? c.updated(formatMoment(new Date(since).toISOString(), language))
          : c.wait}
      </p>
    </div>
  );
}

function watchConnection(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV === "production") {
    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    await registration.update();
    return;
  }
  // A production build that ran at this address would answer for this one.
  const left = await navigator.serviceWorker.getRegistrations();
  if (!left.length) return;
  await Promise.all(left.map((registration) => registration.unregister()));
  for (const name of await caches.keys()) {
    if (name.startsWith("bluedeck-")) await caches.delete(name);
  }
}
