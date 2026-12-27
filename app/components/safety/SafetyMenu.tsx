"use client";

import { Ban, Ellipsis, Flag } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { MemberSubject } from "../../lib/memberSubjects";
import { useLanguage } from "../LanguageProvider";
import { IconButton } from "../ui/Button";
import { Row, Rows } from "../ui/Card";
import { Dialog } from "../ui/Dialog";
import { ReportDialog } from "./ReportDialog";
import { useBlocking } from "./useBlocking";

const copy = {
  en: {
    more: "More actions",
    report: "Report",
    reportText: "Tell the BlueDeck team that something is wrong",
    block: "Block this person",
    blockText: "You no longer hear from each other",
    unblock: "Remove block",
    unblockText: "You can write to each other again",
  },
  tr: {
    more: "Diğer işlemler",
    report: "Şikâyet et",
    reportText: "Bir sorunu BlueDeck ekibine bildirin",
    block: "Bu kişiyi engelle",
    blockText: "Artık birbirinize ulaşamazsınız",
    unblock: "Engeli kaldır",
    unblockText: "Yeniden yazışabilirsiniz",
  },
} as const;

/** Reporting and blocking behind three dots, where there is little room. */
export function SafetyMenu({
  subject,
  title,
  blockId = "",
  children,
}: {
  subject: MemberSubject;
  /** Whom it is about. */
  title: string;
  /** The own block that is already there; see useOwnBlock. */
  blockId?: string;
  /** More rows below. They close the window before they act. */
  children?: (close: () => void) => ReactNode;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { block, unblock } = useBlocking();
  const [open, setOpen] = useState<"menu" | "report">();
  const close = () => setOpen(undefined);

  return (
    <>
      <IconButton
        icon={Ellipsis}
        label={c.more}
        aria-haspopup="dialog"
        onClick={() => setOpen("menu")}
      />
      {open === "menu" ? (
        <Dialog title={title} size="small" onClose={close}>
          <Rows>
            <Row
              icon={Flag}
              title={c.report}
              detail={c.reportText}
              onClick={() => setOpen("report")}
            />
            <Row
              icon={Ban}
              title={blockId ? c.unblock : c.block}
              detail={blockId ? c.unblockText : c.blockText}
              onClick={() => {
                close();
                void (blockId ? unblock(blockId) : block(subject));
              }}
            />
            {children?.(close)}
          </Rows>
        </Dialog>
      ) : null}
      {open === "report" ? (
        <ReportDialog
          subject={subject}
          blocked={Boolean(blockId)}
          onClose={close}
        />
      ) : null}
    </>
  );
}
