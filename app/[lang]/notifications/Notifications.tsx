"use client";

import { Bell, MessageCircle, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button, IconLink } from "../../components/ui/Button";
import { Card, Row, Rows } from "../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../components/ui/State";
import { formatNearDay, formatTime } from "../../lib/dates";
import { clearShownNews } from "../../lib/deviceNews";
import { notify } from "../../lib/feedback";
import { translatePhrase, type Language } from "../../lib/i18n";
import {
  changeMemberData,
  memberApi,
  memberApiMessage,
  useMemberData,
} from "../../lib/memberApi";
import {
  notificationsAddress,
  unreadAddress,
  type NotificationEntry,
  type NotificationList,
  type UnreadOverview,
} from "../../lib/notifications";
import { notificationText } from "../../lib/notificationTexts";
import { DevicePushNote } from "./DevicePushNote";
import { notificationLook } from "./looks";
import styles from "./notifications.module.css";

const copy = {
  en: {
    dashboard: "Dashboard",
    title: "Notifications",
    settings: "Notification settings",
    messages: (count: number) =>
      count === 1 ? "New message" : `New messages from ${count} people`,
    messagesText: "Open your conversations",
    earlier: "Earlier",
    news: "New",
    more: "Show more",
    emptyTitle: "Nothing new yet",
    emptyText:
      "Applications, invitations, checklists and documents that need you appear here.",
  },
  tr: {
    dashboard: "Panel",
    title: "Bildirimler",
    settings: "Bildirim ayarları",
    messages: (count: number) =>
      count === 1 ? "Yeni mesajınız var" : `${count} kişiden yeni mesaj`,
    messagesText: "Yazışmalarınızı açın",
    earlier: "Daha eski",
    news: "Yeni",
    more: "Daha fazla göster",
    emptyTitle: "Henüz bildiriminiz yok",
    emptyText:
      "Başvuru, davet, kontrol listesi ve belgelerinizle ilgili gelişmeler burada görünür.",
  },
} as const;

/** Everything new for a member. Opening the list is enough to have seen it. */
export function Notifications() {
  const { language } = useLanguage();
  const c = copy[language];
  const unread = useMemberData<UnreadOverview>(unreadAddress).data;
  const { data, error, reload } = useMemberData<NotificationList>(
    notificationsAddress,
    { refreshSeconds: 60 },
  );
  const [older, setOlder] = useState<NotificationList>();
  const [loadingOlder, setLoadingOlder] = useState(false);
  const recent = data?.notifications || [];
  const oldest = recent[recent.length - 1]?.id || 0;
  const all = [
    ...recent,
    ...(older?.notifications || []).filter((entry) => entry.id < oldest),
  ];
  const more = older ? older.more : data?.more;

  // What was new when it came onto the page stays marked while it is open.
  const [marked, setMarked] = useState<readonly number[]>([]);
  const unseen = all.filter(({ id, read }) => !read && !marked.includes(id));
  if (unseen.length) setMarked([...marked, ...unseen.map(({ id }) => id)]);

  // An entry further down may be unread as well.
  const hasNews =
    all.some(({ read }) => !read) || Boolean(unread?.notifications);
  useSeen(recent[0]?.id || 0, hasNews);

  async function loadOlder() {
    setLoadingOlder(true);
    try {
      const next = await memberApi<NotificationList>(
        `${notificationsAddress}?before=${all[all.length - 1].id}`,
      );
      // The recent ones as well: new entries push them out of the first page.
      setOlder({
        notifications: [...all, ...next.notifications],
        more: next.more,
      });
    } catch (problem) {
      notify.error(translatePhrase(memberApiMessage(problem), language));
    } finally {
      setLoadingOlder(false);
    }
  }

  return (
    <Page width="narrow" busy={!data && !error}>
      <PageHeader
        title={c.title}
        back={{ href: "/dashboard", label: c.dashboard }}
        actions={
          <IconLink
            href="/settings/notifications"
            icon={Settings}
            label={c.settings}
            outlined
          />
        }
      />
      <Stack>
        <DevicePushNote />
        {unread?.conversations ? (
          <Card>
            <Rows>
              <Row
                href="/messages"
                icon={MessageCircle}
                title={c.messages(unread.conversations)}
                detail={c.messagesText}
              />
            </Rows>
          </Card>
        ) : null}
        {!data ? (
          error ? (
            <ErrorState
              message={translatePhrase(memberApiMessage(error), language)}
              onRetry={() => void reload()}
            />
          ) : (
            <Loading />
          )
        ) : all.length ? (
          <>
            {groupByDay(all, language).map(({ title, entries }) => (
              <Card key={title} title={title}>
                <Rows>
                  {entries.map((entry) => (
                    <NotificationRow
                      key={entry.id}
                      entry={entry}
                      isNew={marked.includes(entry.id)}
                      language={language}
                    />
                  ))}
                </Rows>
              </Card>
            ))}
            {more ? (
              <Button
                tone="quiet"
                wide
                pending={loadingOlder}
                onClick={() => void loadOlder()}
              >
                {c.more}
              </Button>
            ) : null}
          </>
        ) : unread?.conversations ? null : (
          <EmptyState icon={Bell} title={c.emptyTitle}>
            {c.emptyText}
          </EmptyState>
        )}
      </Stack>
    </Page>
  );
}

function NotificationRow({
  entry,
  isNew,
  language,
}: {
  entry: NotificationEntry;
  isNew: boolean;
  language: Language;
}) {
  const { title, body } = notificationText(entry.kind, entry.facts, language);
  const { icon, tone } = notificationLook(entry.kind);
  const day = formatNearDay(entry.at, language);
  const time = isNearDay(day, language) ? formatTime(entry.at, language) : day;
  return (
    <Row
      href={entry.link}
      icon={icon}
      tone={tone}
      title={title}
      detail={
        <>
          {body}
          <time dateTime={entry.at} className={styles.when}>
            {time}
          </time>
        </>
      }
      trailing={
        isNew ? <span className={styles.new}>{copy[language].news}</span> : null
      }
    />
  );
}

function isNearDay(day: string, language: Language) {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  return [now, yesterday].some(
    (near) => formatNearDay(near.toISOString(), language) === day,
  );
}

/** Today, yesterday, and everything before that together. */
function groupByDay(entries: NotificationEntry[], language: Language) {
  const groups: Array<{ title: string; entries: NotificationEntry[] }> = [];
  for (const entry of entries) {
    const day = formatNearDay(entry.at, language);
    const title = isNearDay(day, language) ? day : copy[language].earlier;
    const last = groups[groups.length - 1];
    if (last?.title === title) last.entries.push(entry);
    else groups.push({ title, entries: [entry] });
  }
  return groups;
}

/** Tells BlueDeck that the list was seen. */
function useSeen(newestId: number, hasNews: boolean) {
  useEffect(() => {
    if (!newestId || !hasNews) return;
    const tell = () => {
      if (document.visibilityState !== "visible") return;
      memberApi(notificationsAddress, {
        method: "PATCH",
        body: { upTo: newestId },
      })
        .then(() => {
          changeMemberData<UnreadOverview>(unreadAddress, (overview) => ({
            ...overview,
            notifications: 0,
            links: [],
          }));
          return clearShownNews();
        })
        // The next visit tries again.
        .catch(() => {});
    };
    tell();
    document.addEventListener("visibilitychange", tell);
    return () => document.removeEventListener("visibilitychange", tell);
  }, [newestId, hasNews]);

  useEffect(
    () => () =>
      changeMemberData<NotificationList>(notificationsAddress, (list) => ({
        ...list,
        notifications: list.notifications.map((entry) => ({
          ...entry,
          read: true,
        })),
      })),
    [],
  );
}
