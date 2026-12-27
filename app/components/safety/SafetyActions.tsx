"use client";

import { Ban, Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useAccountAccess } from "../../lib/accountAccess";
import type { MemberSubject } from "../../lib/memberSubjects";
import { useLanguage } from "../LanguageProvider";
import { TextButton } from "../ui/Button";
import { ActionRow } from "../ui/Page";
import { ReportDialog } from "./ReportDialog";
import { useBlocking } from "./useBlocking";

const copy = {
  en: {
    report: "Report",
    block: "Block",
    blockJob: "Block this employer",
  },
  tr: {
    report: "Şikâyet et",
    block: "Engelle",
    blockJob: "İlan sahibini engelle",
  },
} as const;

/**
 * The quiet way to report or to block whoever is behind something. A visitor
 * signs in first.
 */
export function SafetyActions({
  subject,
  blocked = false,
  onBlocked,
  children,
}: {
  subject: MemberSubject;
  /** True below a BlockedNote, which already offers to end the block. */
  blocked?: boolean;
  /** For what does not load itself again. */
  onBlocked?: () => void;
  /** More quiet actions, shown before these two. */
  children?: ReactNode;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const router = useRouter();
  const account = useAccountAccess();
  const { busy, block } = useBlocking();
  const [reporting, setReporting] = useState(false);

  function asMember(action: () => void) {
    if (account.status !== "signed-out") return action();
    const page = `${window.location.pathname}${window.location.search}`;
    router.push(`/login?next=${encodeURIComponent(page)}`);
  }

  return (
    <>
      <ActionRow>
        {children}
        <TextButton
          tone="quiet"
          icon={Flag}
          onClick={() => asMember(() => setReporting(true))}
        >
          {c.report}
        </TextButton>
        {blocked ? null : (
          <TextButton
            tone="quiet"
            icon={Ban}
            disabled={busy}
            onClick={() =>
              asMember(() => {
                void block(subject).then((done) => {
                  if (done) onBlocked?.();
                });
              })
            }
          >
            {subject.kind === "job" ? c.blockJob : c.block}
          </TextButton>
        )}
      </ActionRow>
      {reporting ? (
        <ReportDialog
          subject={subject}
          blocked={blocked}
          onClose={() => setReporting(false)}
          onBlocked={onBlocked}
        />
      ) : null}
    </>
  );
}
