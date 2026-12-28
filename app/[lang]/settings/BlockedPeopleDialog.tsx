"use client";

import { Ban, BriefcaseBusiness, IdCard, UserRound } from "lucide-react";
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
import type { Language } from "../../lib/languages";
import { formatJobListingNumber } from "../../lib/jobPosts";
import { useMemberData } from "../../lib/memberApi";
import type { KnownAs, MemberBlock } from "../../lib/memberSubjects";
import { positionLabel } from "../../lib/yachtLabels";

const copy = {
  en: {
    title: "Blocked people",
    text: "You do not see these people and their job posts in the lists.",
    none: "You have not blocked anybody",
    since: (day: string) => `Blocked on ${day}`,
    employer: "Employer of this job post",
    member: "BlueDeck member",
    remove: "Remove block",
  },
  tr: {
    title: "Engellediğiniz kişiler",
    text: "Bu kişileri ve ilanlarını listelerde görmezsiniz.",
    none: "Kimseyi engellemediniz",
    since: (day: string) => `Engellendi: ${day}`,
    employer: "Bu ilanın sahibi",
    member: "BlueDeck üyesi",
    remove: "Engeli kaldır",
  },
} as const;

/** The person as this member met them. */
function describe(known: KnownAs, language: Language) {
  const c = copy[language];
  switch (known.kind) {
    case "crew":
      return {
        icon: IdCard,
        title: `Crew ID ${known.crewId}`,
        detail: positionLabel(known.position || "", language),
      };
    case "job":
      return {
        icon: BriefcaseBusiness,
        title: [
          positionLabel(known.title, language) || known.title,
          formatJobListingNumber(known.number),
        ].join(" "),
        detail: c.employer,
      };
    default:
      return { icon: UserRound, title: known.name || c.member, detail: "" };
  }
}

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
            {shown.map((block) => {
              const person = describe(block.knownAs, language);
              return (
                <Row
                  key={block.id}
                  icon={person.icon}
                  title={person.title}
                  detail={[
                    person.detail,
                    c.since(formatDay(block.since, language)),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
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
              );
            })}
          </Rows>
          {more}
        </>
      ) : (
        <EmptyState icon={Ban} title={c.none} />
      )}
    </Dialog>
  );
}
