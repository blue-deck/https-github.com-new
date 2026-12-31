"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { listenToApp } from "../lib/appShell";
import {
  clearShownNews,
  openedFromNews,
  showNewsCount,
} from "../lib/deviceNews";
import { keepDevicePush } from "../lib/devicePush";
import type { Language } from "../lib/languages";
import {
  readChosenLanguage,
  readLanguage,
  subscribeLanguage,
} from "../lib/languageStore";
import { memberApi, reloadShownData, useMemberData } from "../lib/memberApi";
import { isMemberPage } from "../lib/memberPages";
import {
  notificationsAddress,
  notificationSettingsAddress,
  unreadAddress,
  type UnreadOverview,
} from "../lib/notifications";
import { useSitePath } from "../lib/useSitePath";
import { useLanguage } from "./LanguageProvider";

const copy = {
  en: { title: "Notifications", news: (count: number) => `${count} new` },
  tr: { title: "Bildirimler", news: (count: number) => `${count} yeni` },
} as const;

/**
 * The way to everything new, on every page of a member. It also keeps the
 * rest of the site and the device up to date about it.
 */
export function NotificationBell({
  userId,
  className,
}: {
  userId: string;
  className?: string;
}) {
  const pathname = useSitePath();
  const c = copy[useLanguage().language];
  const overview = useMemberData<UnreadOverview>(
    userId ? unreadAddress : null,
    { refreshSeconds: 60 },
  ).data;
  const count = overview ? overview.notifications + overview.conversations : 0;

  useMarkOpened(pathname, overview?.links.includes(pathname) || false);
  useMemberLanguage(userId, overview?.language);
  useDevice(userId);
  useEffect(() => {
    if (overview) showNewsCount(count);
  }, [overview, count]);

  return (
    <Link
      href="/notifications"
      aria-label={count ? `${c.title}, ${c.news(count)}` : c.title}
      aria-current={pathname === "/notifications" ? "page" : undefined}
      className={className}
    >
      <Bell aria-hidden />
      {count ? <span aria-hidden>{count > 9 ? "9+" : count}</span> : null}
    </Link>
  );
}

// People come here for many reasons, so being here does not mean that
// somebody has seen what is new.
const startPages = ["/dashboard", "/profile", "/crew/tasks"];

/** A page that shows what a notification is about makes it old news. */
function useMarkOpened(pathname: string, isNews: boolean) {
  useEffect(() => {
    const clear = () => {
      if (document.visibilityState === "visible") void clearShownNews(pathname);
    };
    clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, [pathname]);

  useEffect(() => {
    if (window.location.hash !== openedFromNews) return;
    const address = `${pathname}${window.location.search}`;
    window.history.replaceState(window.history.state, "", address);
    markRead(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!isNews || startPages.includes(pathname)) return;
    const mark = () => {
      if (document.visibilityState === "visible") markRead(pathname);
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [pathname, isNews]);
}

function markRead(link: string) {
  memberApi(notificationsAddress, { method: "PATCH", body: { link } })
    // The page itself may still show how it was before.
    .then(reloadShownData)
    // The next visit, or the list of notifications, does it.
    .catch(() => {});
}

/** Emails are written in the language the member chose last, on any device. */
function useMemberLanguage(userId: string, known: Language | null | undefined) {
  useEffect(() => {
    if (known === undefined) return;
    const tell = () => {
      const language = readLanguage();
      memberApi(notificationSettingsAddress, {
        method: "PATCH",
        body: { language },
      })
        .then(() => rememberTold(`${userId} ${language}`))
        .catch(() => {});
    };
    // It may have been chosen before the login.
    const chosen = readChosenLanguage();
    const isNews =
      chosen && chosen !== known && readTold() !== `${userId} ${chosen}`;
    if (known === null || isNews) tell();
    return subscribeLanguage(tell);
  }, [userId, known]);
}

// What this device has told BlueDeck: a member with two devices hears from
// BlueDeck in the language of the last choice, not of the last visit.
const toldUnder = "bluedeck.language-told";

function readTold() {
  try {
    return window.localStorage.getItem(toldUnder);
  } catch {
    return null;
  }
}

function rememberTold(told: string) {
  try {
    window.localStorage.setItem(toldUnder, told);
  } catch {
    // It is told once more on the next page.
  }
}

/** Notifications of this device, and what its worker or its app reports. */
function useDevice(userId: string) {
  const router = useRouter();
  useEffect(() => {
    if (!userId) return;
    void keepDevicePush(userId);
    return subscribeLanguage(() => void keepDevicePush(userId));
  }, [userId]);

  useEffect(() => {
    const worker = navigator.serviceWorker;
    const arrived = (link: string) => {
      const isSeen = isReading(link);
      reloadShownData();
      return isSeen;
    };
    const open = (link: string, isNews: boolean) => {
      if (isNews) markRead(link);
      follow(link, (page) => {
        // What an email leads to does its work once, when it is loaded.
        if (isMemberPage(page.split(/[?#]/)[0])) router.push(page);
        else window.location.assign(page);
      });
    };
    const listen = ({ data, ports }: MessageEvent) => {
      if (data?.type === "news") ports[0]?.postMessage(arrived(data.link));
      if (data?.type === "open") {
        ports[0]?.postMessage(true);
        open(data.link, true);
      }
    };
    worker?.addEventListener("message", listen);
    const stop = listenToApp({ news: arrived, open });
    return () => {
      worker?.removeEventListener("message", listen);
      stop();
    };
  }, [router]);
}

/**
 * A conversation shows a new message at once, in front of the reader's eyes.
 * On any other page a change is easily missed.
 */
function isReading(link: string) {
  return (
    document.visibilityState === "visible" &&
    link.startsWith("/messages/") &&
    link === window.location.pathname
  );
}

/** Like a tap on a link: a page with unsaved work can ask first. */
function follow(target: string, go: (target: string) => void) {
  const link = document.createElement("a");
  link.href = target;
  link.addEventListener("click", (event) => {
    event.preventDefault();
    go(target);
  });
  document.body.append(link);
  link.click();
  link.remove();
}
