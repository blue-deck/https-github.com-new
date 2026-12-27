"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { clearShownNews, showNewsCount } from "../lib/deviceNews";
import { keepDevicePush } from "../lib/devicePush";
import { readLanguage, subscribeLanguage } from "../lib/languageStore";
import { memberApi, refreshMemberData, useMemberData } from "../lib/memberApi";
import {
  notificationsAddress,
  notificationSettingsAddress,
  unreadAddress,
  type UnreadOverview,
} from "../lib/notifications";
import { useLanguage } from "./LanguageProvider";

const copy = {
  en: { title: "Notifications", news: (count: number) => `${count} new` },
  tr: { title: "Bildirimler", news: (count: number) => `${count} yeni` },
} as const;

/**
 * The way to everything new, on every page of a member. It also keeps the
 * rest of the site and the device up to date about it.
 */
export function NotificationBell({ userId }: { userId: string }) {
  const pathname = usePathname() || "/";
  const c = copy[useLanguage().language];
  const overview = useMemberData<UnreadOverview>(
    // Asked once the account is known: a visitor of a public page whose
    // session has ended must not be sent to the sign-in page.
    userId ? unreadAddress : null,
    { refreshSeconds: 60 },
  ).data;
  const count = overview ? overview.notifications + overview.conversations : 0;

  useMarkOpened(pathname, overview?.links.includes(pathname) || false);
  useMemberLanguage(overview?.language);
  useDevice(userId);
  useEffect(() => {
    if (overview) showNewsCount(count);
  }, [overview, count]);

  return (
    <Link
      href="/notifications"
      aria-label={count ? `${c.title}, ${c.news(count)}` : c.title}
      aria-current={pathname === "/notifications" ? "page" : undefined}
      className="bd-focus bd-site-account-trigger bd-site-bell"
      data-i18n-ignore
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
    void clearShownNews(pathname);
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
    .then(() => refreshMemberData(notificationsAddress))
    // The next visit, or the list of notifications, does it.
    .catch(() => {});
}

/** E-mails are written in the language the member chose last. */
function useMemberLanguage(known: string | null | undefined) {
  useEffect(() => {
    if (known === undefined) return;
    const save = () => {
      memberApi(notificationSettingsAddress, {
        method: "PATCH",
        body: { language: readLanguage() },
      }).catch(() => {});
    };
    if (known === null) save();
    return subscribeLanguage(save);
  }, [known]);
}

/** Notifications of this device, and what its service worker reports. */
function useDevice(userId: string) {
  const router = useRouter();
  useEffect(() => {
    if (!userId) return;
    void keepDevicePush(userId);
    return subscribeLanguage(() => void keepDevicePush(userId));
  }, [userId]);

  useEffect(() => {
    const worker = navigator.serviceWorker;
    if (!worker) return;
    const listen = ({ data, ports }: MessageEvent) => {
      if (data?.type === "news") {
        refreshMemberData(notificationsAddress, "/api/messages");
      }
      if (data?.type === "open") {
        ports[0]?.postMessage(true);
        markRead(data.link);
        follow(data.link, (link) => router.push(link));
      }
    };
    worker.addEventListener("message", listen);
    return () => worker.removeEventListener("message", listen);
  }, [router]);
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
