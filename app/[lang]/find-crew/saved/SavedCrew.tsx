"use client";

import { Bookmark, Lock } from "lucide-react";
import {
  crewAvailabilityLabel,
  nationalityLabel,
} from "../../../components/crewProfileTexts";
import { useLanguage } from "../../../components/LanguageProvider";
import { ButtonLink } from "../../../components/ui/Button";
import {
  Card,
  CardFooter,
  CardHint,
  Pill,
  Row,
  Rows,
} from "../../../components/ui/Card";
import { Page, PageHeader } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { useShowMore } from "../../../components/ui/useShowMore";
import { useMemberData } from "../../../lib/memberApi";
import { placeLabel } from "../../../lib/places";
import type { SavedCrewList } from "../../../lib/savedLists";
import { positionLabel } from "../../../lib/yachtLabels";

const copy = {
  en: {
    back: "Find crew",
    title: "Saved crew",
    text: "Only you can see this list.",
    find: "Find crew",
    emptyTitle: "Nobody saved yet",
    emptyText: "Open a profile and tap Save to find the person here again.",
    hidden: (count: number) =>
      count === 1
        ? "1 saved person is not in the directory at the moment."
        : `${count} saved people are not in the directory at the moment.`,
    otherTitle: "This list is for captain and yacht accounts",
    otherText: "With your crew account you can save job posts instead.",
    jobs: "Browse jobs",
  },
  tr: {
    back: "Mürettebat Bul",
    title: "Kaydettiğiniz mürettebat",
    text: "Bu listeyi yalnızca siz görürsünüz.",
    find: "Mürettebat Bul",
    emptyTitle: "Henüz kimseyi kaydetmediniz",
    emptyText: "Bir profili açıp Kaydet’e dokunun; kişi burada görünür.",
    hidden: (count: number) =>
      `Kaydettiğiniz ${count} kişi şu anda listede görünmüyor.`,
    otherTitle: "Bu liste kaptan ve yat hesapları içindir",
    otherText: "Mürettebat hesabınızla iş ilanlarını kaydedebilirsiniz.",
    jobs: "İlanlara bak",
  },
};

/** The people a captain wants to come back to. */
export function SavedCrew() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, loading, reload } = useMemberData<SavedCrewList>(
    "/api/find-crew/saved",
  );
  const { shown, more } = useShowMore(data?.crew || []);
  const hidden = data?.hidden ? (
    <CardHint>{c.hidden(data.hidden)}</CardHint>
  ) : null;
  return (
    <Page width="narrow" busy={loading}>
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: "/find-crew", label: c.back }}
      />
      {!data ? (
        !error ? (
          <Loading />
        ) : error.code === "hiring_account_required" ? (
          <EmptyState
            icon={Lock}
            title={c.otherTitle}
            action={
              <ButtonLink href="/jobs" tone="primary">
                {c.jobs}
              </ButtonLink>
            }
          >
            {c.otherText}
          </EmptyState>
        ) : (
          <ErrorState onRetry={() => void reload()} />
        )
      ) : data.crew.length ? (
        <Card>
          <Rows>
            {shown.map((person) => (
              <Row
                key={person.crewId}
                href={`/find-crew/${encodeURIComponent(person.crewId)}`}
                initials={person.initials}
                photo={person.profilePhotoUrl}
                title={person.displayName}
                detail={[
                  positionLabel(person.currentPosition, language),
                  nationalityLabel(person.nationality, language),
                  placeLabel(person.location, language),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  person.availabilityStatus ? (
                    <Pill
                      tone={
                        person.availabilityStatus === "Available"
                          ? "success"
                          : "neutral"
                      }
                    >
                      {crewAvailabilityLabel(
                        person.availabilityStatus,
                        language,
                      )}
                    </Pill>
                  ) : null
                }
              />
            ))}
          </Rows>
          {more || hidden ? (
            <CardFooter>
              {more}
              {hidden}
            </CardFooter>
          ) : null}
        </Card>
      ) : (
        <>
          <EmptyState
            icon={Bookmark}
            title={c.emptyTitle}
            action={
              <ButtonLink href="/find-crew" tone="primary">
                {c.find}
              </ButtonLink>
            }
          >
            {c.emptyText}
          </EmptyState>
          {hidden}
        </>
      )}
    </Page>
  );
}
