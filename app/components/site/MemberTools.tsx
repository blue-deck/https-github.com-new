"use client";

import { LogOut } from "lucide-react";
import { useAccountAccess } from "../../lib/accountAccess";
import { accountType } from "../../lib/accountTypes";
import { useMemberData } from "../../lib/memberApi";
import { unreadAddress, type UnreadOverview } from "../../lib/notifications";
import { endWebBrowserSession } from "../../lib/webBrowserSession";
import { useLanguage } from "../LanguageProvider";
import { NotificationBell } from "../NotificationBell";
import { PersonPhoto } from "../PersonPhoto";
import { Dialog } from "../ui/Dialog";
import { memberAreas } from "./areas";
import { LanguageChoice } from "./LanguageChoice";
import { MenuList } from "./MenuList";
import styles from "./site.module.css";
import { useMenu } from "./useMenu";

const copy = {
  en: {
    open: "Open account menu",
    account: "BlueDeck account",
    areas: "Your areas",
    more: "More",
    logOut: "Log out",
    news: (count: number) => `${count} new`,
  },
  tr: {
    open: "Hesap menüsünü aç",
    account: "BlueDeck hesabı",
    areas: "Alanlarınız",
    more: "Diğer",
    logOut: "Çıkış yap",
    news: (count: number) => `${count} yeni`,
  },
};

/** The right end of the header for a member: what is new, and the menu. */
export function MemberTools({ userId }: { userId: string }) {
  const c = copy[useLanguage().language];
  const { person } = useAccountAccess();
  const menu = useMenu();
  return (
    <>
      <NotificationBell userId={userId} className={styles.tool} />
      <button
        type="button"
        className={styles.tool}
        data-person
        aria-label={c.open}
        aria-haspopup="dialog"
        onClick={menu.open}
      >
        <span aria-hidden>
          <PersonPhoto person={person} />
        </span>
      </button>
      {menu.isOpen ? <AccountMenu onClose={menu.close} /> : null}
    </>
  );
}

/** Everything a member can reach, in one place. */
export function AccountMenu({ onClose }: { onClose: () => void }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { person, capabilities } = useAccountAccess();
  const count =
    useMemberData<UnreadOverview>(unreadAddress).data?.conversations || 0;
  return (
    <Dialog
      placement="side"
      title={person?.name || person?.email || c.account}
      description={
        capabilities ? accountType(capabilities.role, language).name : undefined
      }
      lead={
        <span className={styles.portrait} aria-hidden>
          <PersonPhoto person={person} />
        </span>
      }
      footer={
        <div className={styles.menuFoot}>
          <button
            type="button"
            className={styles.logOut}
            onClick={() => void logOut()}
          >
            <LogOut aria-hidden />
            {c.logOut}
          </button>
          <LanguageChoice />
        </div>
      }
      onClose={onClose}
    >
      <MenuList
        label={c.areas}
        names={memberAreas(capabilities, Boolean(person?.isAdmin))}
        capabilities={capabilities}
        news={{ messages: { count, label: c.news(count) } }}
        onLeave={onClose}
      />
      <MenuList
        label={c.more}
        names={["settings", "support", "blog"]}
        onLeave={onClose}
      />
    </Dialog>
  );
}

async function logOut() {
  const ended = await endWebBrowserSession("manual");
  if (ended) window.location.replace("/login");
  else window.location.reload();
}
