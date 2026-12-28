"use client";

import { WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { clearLegacySensitiveClientStorage } from "../lib/clientStorageSecurity";
import { formatMoment } from "../lib/dates";
import { keepPage, tidyCopies } from "../lib/deviceCopies";
import { reloadShownData, useAgeOfScreen } from "../lib/memberApi";
import { useSignedInUser } from "../lib/signedInUser";
import { useLanguage } from "./LanguageProvider";

const copy = {
  en: {
    offline: "Offline",
    slow: "Weak connection",
    updated: (moment: string) => `Last updated: ${moment}`,
    wait: "You can go on once you are connected again.",
  },
  tr: {
    offline: "Çevrimdışı",
    slow: "Bağlantı zayıf",
    updated: (moment: string) => `Son güncelleme: ${moment}`,
    wait: "Bağlantı gelince devam edebilirsiniz.",
  },
} as const;

/** What the page itself needs comes first. */
const beforeKeeping = 4_000;
const betweenAttempts = 30_000;

/** Between BlueDeck and the device: the connection, and what stays here. */
export function PlatformBridge() {
  const pathname = usePathname() || "/";
  const userId = useSignedInUser();

  useEffect(() => {
    clearLegacySensitiveClientStorage();
    registerServiceWorker().catch((error) => {
      console.warn("BlueDeck could not prepare for being offline.", error);
    });
  }, []);

  useEffect(() => {
    // At the start and whenever somebody signs in or out.
    void tidyCopies().catch(() => {});
  }, [userId]);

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
        installed.matches || (navigator as IosNavigator).standalone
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
  const { loadedAt, unconfirmedSince } = useAgeOfScreen();
  const waiting = online && unconfirmedSince > 0;

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(reloadShownData, betweenAttempts);
    return () => window.clearInterval(timer);
  }, [waiting]);

  if (online && !waiting) return null;
  const since = online ? unconfirmedSince : loadedAt;
  return (
    <div className="bd-network-banner" role="status" data-i18n-ignore>
      <WifiOff aria-hidden />
      <p>
        <strong>{online ? c.slow : c.offline}</strong>{" "}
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
