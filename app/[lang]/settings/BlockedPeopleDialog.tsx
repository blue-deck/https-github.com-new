"use client";

import { Ban, UserRound } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { useBlocking } from "../../components/safety/useBlocking";
import { Button } from "../../components/ui/Button";
import { Row, Rows } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { EmptyState, ErrorState, Loading } from "../../components/ui/State";
import { useShowMore } from "../../components/ui/useShowMore";
import { formatDay } from "../../lib/dates";
import { failureText } from "../../lib/failureText";
import { useMemberData } from "../../lib/memberApi";
import type { MemberBlock } from "../../lib/memberSubjects";

const copy = {
  en: {
    title: "Blocked people",
    text: "You and these people cannot write to or invite each other.",
    none: "You have not blocked anybody",
    since: (day: string) => `Blocked on ${day}`,
    member: "BlueDeck member",
    remove: "Remove block",
  },
  tr: {
    title: "Engellediğiniz kişiler",
    text: "Bu kişilerle birbirinize yazamaz, davet gönderemezsiniz.",
    none: "Kimseyi engellemediniz",
    since: (day: string) => `Engellendi: ${day}`,
    member: "BlueDeck üyesi",
    remove: "Engeli kaldır",
  },
} as const;

export function BlockedPeopleDialog({ onClose }: { onClose: () => void }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ blocks: MemberBlock[] }>(
    "/api/blocks",
  );
  const { busy, unblock } = useBlocking();
  const [removing, setRemoving] = useState("");
  const { shown, more } = useShowMore(data?.blocks || []);

  return (
    <Dialog
      title={c.title}
      description={data?.blocks.length ? c.text : undefined}
      busy={busy}
      onClose={onClose}
    >
      {!data ? (
        error ? (
          <ErrorState
            message={failureText(error, language)}
            onRetry={() => void reload()}
          />
        ) : (
          <Loading rows={2} inCard />
        )
      ) : data.blocks.length ? (
        <>
          <Rows>
            {shown.map((block) => (
              <Row
                key={block.id}
                icon={UserRound}
                title={block.knownAs.name || c.member}
                detail={c.since(formatDay(block.since, language))}
                trailing={
                  <Button
                    size="small"
                    pending={busy && removing === block.id}
                    disabled={busy}
                    onClick={() => {
                      setRemoving(block.id);
                      void unblock(block.id);
                    }}
                  >
                    {c.remove}
                  </Button>
                }
              />
            ))}
          </Rows>
          {more}
        </>
      ) : (
        <EmptyState icon={Ban} title={c.none} />
      )}
    </Dialog>
  );
}
