"use client";

import { Check, Copy } from "lucide-react";
import Image from "next/image";
import { InvitationOffer } from "../../components/invitations/InvitationOffer";
import { useLanguage } from "../../components/LanguageProvider";
import { OwnPhoto } from "../../components/OwnPhoto";
import { memberAreas } from "../../components/site/areas";
import { Page, Stack } from "../../components/ui/Page";
import { ErrorState } from "../../components/ui/State";
import { WaitingTiles } from "../../components/ui/Tiles";
import { useCopy } from "../../components/ui/useCopy";
import {
  refreshAccountAccess,
  useAccountAccess,
  type AccountAccess,
} from "../../lib/accountAccess";
import {
  overviewAddress,
  type AccountOverview,
} from "../../lib/accountOverview";
import { accountType } from "../../lib/accountTypes";
import { useMemberData } from "../../lib/memberApi";
import { useSignedInUser } from "../../lib/signedInUser";
import { positionLabel } from "../../lib/yachtLabels";
import { AreaTiles } from "./AreaTiles";
import styles from "./dashboard.module.css";

const copy = {
  en: {
    title: "Dashboard",
    copyId: (crewId: string) => `Copy your Crew ID ${crewId}`,
    copied: "Copied",
    loading: "Loading…",
  },
  tr: {
    title: "Panel",
    copyId: (crewId: string) => `Crew ID’nizi kopyalayın: ${crewId}`,
    copied: "Kopyalandı",
    loading: "Yükleniyor…",
  },
} as const;

/** Where a member starts: what waits for an answer, and every area. */
export function DashboardPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const account = useAccountAccess();
  // Both are asked for at the same time; nobody waits for one after the other.
  const { data, error } = useMemberData<AccountOverview>(
    useSignedInUser() ? overviewAddress : null,
    { refreshSeconds: 60 },
  );

  if (account.status === "unavailable") {
    return (
      <Page width="narrow">
        <h1 className="sr-only">{c.title}</h1>
        <ErrorState onRetry={refreshAccountAccess} />
      </Page>
    );
  }
  const ready = account.status === "ready";
  return (
    <Page busy={!ready}>
      <Stack>
        <header className={styles.greeting} data-on-dark>
          <Image
            className={styles.picture}
            src="/media/dashboard-workspace-ribbon.webp"
            alt=""
            fill
            sizes="(min-width: 768px) 760px, 100vw"
            preload
          />
          {ready ? (
            <Person account={account} />
          ) : (
            <>
              <span className={styles.noPhoto} aria-hidden />
              <h1 className="sr-only">{c.title}</h1>
            </>
          )}
        </header>
        {data?.invitations?.map((invitation) => (
          <InvitationOffer key={invitation.token} invitation={invitation} />
        ))}
        {ready ? (
          <AreaTiles
            names={memberAreas(
              account.capabilities,
              account.person.isAdmin,
            ).filter((name) => name !== "dashboard")}
            overview={data ?? (error ? null : undefined)}
          />
        ) : (
          <WaitingTiles label={c.loading} />
        )}
      </Stack>
    </Page>
  );
}

/** Whose account this is. */
function Person({
  account: { userId, person, capabilities },
}: {
  account: Extract<AccountAccess, { status: "ready" }>;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { copied, copy: copyText } = useCopy();
  const { worksOnBoard, crewId, position, role } = capabilities;
  return (
    <>
      <OwnPhoto userId={userId} person={person} onCv={worksOnBoard} />
      <div className={styles.person}>
        <h1>{person.name || person.email}</h1>
        <p>
          {positionLabel(position, language) ||
            accountType(role, language).name}
        </p>
        {worksOnBoard && crewId ? (
          <button
            type="button"
            className={styles.crewId}
            aria-label={copied ? c.copied : c.copyId(crewId)}
            onClick={() => void copyText(crewId)}
          >
            {copied ? c.copied : `Crew ID ${crewId}`}
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </button>
        ) : null}
      </div>
    </>
  );
}
