"use client";

import Link from "next/link";
import { useAccountAccess } from "../../lib/accountAccess";
import { useMemberData } from "../../lib/memberApi";
import { unreadAddress, type UnreadOverview } from "../../lib/notifications";
import { useSignedInUser } from "../../lib/signedInUser";
import { useSitePath } from "../../lib/useSitePath";
import { useLanguage } from "../LanguageProvider";
import { areas, isCurrent, memberTabs, type AreaName } from "./areas";
import styles from "./site.module.css";

const copy = {
  en: { label: "Quick access", news: (count: number) => `${count} new` },
  tr: { label: "Hızlı erişim", news: (count: number) => `${count} yeni` },
};

/**
 * On a phone a member reaches the main areas with the thumb. The bar is there
 * from the first moment, and its places follow, see `beforeFirstPaint` in
 * app/layout.tsx.
 */
export function MemberTabs() {
  const user = useSignedInUser();
  const pathname = useSitePath();
  // A conversation has the field for writing there.
  if (user === "" || pathname.startsWith("/messages/")) return null;
  return (
    <div className={styles.tabs} data-site-tabs data-i18n-ignore>
      {user ? <Tabs pathname={pathname} /> : null}
    </div>
  );
}

function Tabs({ pathname }: { pathname: string }) {
  const c = copy[useLanguage().language];
  const { capabilities } = useAccountAccess();
  const unread =
    useMemberData<UnreadOverview>(unreadAddress).data?.conversations || 0;
  return (
    <nav aria-label={c.label}>
      {memberTabs(capabilities).map((name, place) =>
        name ? (
          <Tab
            key={name}
            name={name}
            current={isCurrent(pathname, name)}
            news={name === "messages" ? unread : 0}
          />
        ) : (
          <span key={place} />
        ),
      )}
    </nav>
  );
}

function Tab({
  name,
  current,
  news,
}: {
  name: AreaName;
  current: boolean;
  news: number;
}) {
  const { language } = useLanguage();
  const area = areas[name];
  const Icon = area.icon;
  const text = "short" in area ? area.short[language] : area[language];
  return (
    <Link
      href={area.href}
      aria-current={current ? "page" : undefined}
      aria-label={news ? `${text}, ${copy[language].news(news)}` : undefined}
    >
      <span className={styles.tabIcon}>
        <Icon aria-hidden />
        {news ? <strong aria-hidden>{news > 9 ? "9+" : news}</strong> : null}
      </span>
      {text}
    </Link>
  );
}
