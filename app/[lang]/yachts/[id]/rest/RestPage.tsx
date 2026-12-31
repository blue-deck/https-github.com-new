"use client";

import { BedDouble } from "lucide-react";
import { useParams } from "next/navigation";
import { useLanguage } from "../../../../components/LanguageProvider";
import {
  Card,
  CardBody,
  CardHint,
  initialsOf,
  Pill,
  Row,
  Rows,
} from "../../../../components/ui/Card";
import { MonthSteps } from "../../../../components/ui/MonthSteps";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../components/ui/State";
import { localDay } from "../../../../lib/checklists";
import { refreshMemberData, useMemberData } from "../../../../lib/memberApi";
import {
  restStanding,
  type RestMonth,
  type YachtRest,
} from "../../../../lib/restHours";
import { useMonth } from "../../../../lib/useMonth";
import { positionLabel } from "../../../../lib/yachtLabels";
import { YachtProblem } from "../YachtProblem";
import { PersonMonth } from "./PersonMonth";

const copy = {
  en: {
    title: "Hours of rest",
    yacht: "Yacht",
    emptyTitle: "Nobody has hours to write down yet",
    emptyText:
      "Invite your crew. Everybody writes down their own hours, and you see at once when somebody rests too little.",
    written: (count: number) =>
      count === 1 ? "1 day written down" : `${count} days written down`,
    missing: (count: number) => `${count} missing`,
    broken: (count: number) =>
      count === 1 ? "1 day too short" : `${count} days too short`,
    left: "left the yacht",
    agreed: "Approved",
    waiting: "Waits for you",
    none: "Nothing yet",
    hint: "Everybody writes down their own hours. You can correct them, and approve the month at its end.",
  },
  tr: {
    title: "Dinlenme saatleri",
    yacht: "Yat",
    emptyTitle: "Henüz saatini yazacak kimse yok",
    emptyText:
      "Ekibinizi davet edin. Herkes kendi saatini yazar; biri az dinlendiğinde hemen görürsünüz.",
    written: (count: number) => `${count} gün yazıldı`,
    missing: (count: number) => `${count} eksik`,
    broken: (count: number) => `${count} gün yetersiz`,
    left: "yattan ayrıldı",
    agreed: "Onaylandı",
    waiting: "Onayınızı bekliyor",
    none: "Henüz yok",
    hint: "Herkes kendi saatini yazar. Siz düzeltebilir, ay sonunda da onaylayabilirsiniz.",
  },
} as const;

/**
 * Hours of work and rest. The crew comes to its own month right away; the
 * captain chooses somebody first.
 */
export function RestPage() {
  const params = useParams();
  const yachtId = String(params?.id || "");
  const chosen = String(params?.profileId || "");
  const base = `/yachts/${yachtId}/rest`;
  const { month, current, show } = useMonth(
    chosen ? `${base}/${chosen}` : base,
  );
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<YachtRest>(
    `/api/yachts/${yachtId}/rest?month=${month}`,
  );
  if (error && !data) {
    return (
      <Page width="narrow">
        <YachtProblem error={error} onRetry={() => void reload()} />
      </Page>
    );
  }

  const person = data?.people.find(({ profileId }) =>
    chosen ? profileId === chosen : !data.isCaptain,
  );
  const steps = (
    <MonthSteps month={month} first="2020-01" last={current} onChange={show} />
  );
  if (data && person) {
    return (
      <PersonMonth
        key={`${person.profileId} ${month}`}
        data={data}
        person={person}
        steps={steps}
        back={
          data.isCaptain
            ? {
                href: month === current ? base : `${base}?month=${month}`,
                label: c.title,
              }
            : { href: `/yachts/${yachtId}`, label: data.yacht.name || c.yacht }
        }
        onChanged={() => refreshMemberData(`/api/yachts/${yachtId}`)}
      />
    );
  }
  return (
    <Page width="narrow" busy={!data}>
      <PageHeader
        title={c.title}
        back={{
          href: `/yachts/${yachtId}`,
          label: data?.yacht.name || c.yacht,
        }}
      />
      {data && !data.people.length ? (
        <EmptyState icon={BedDouble} title={c.emptyTitle}>
          {c.emptyText}
        </EmptyState>
      ) : (
        <Stack>
          <Card>
            <CardBody>{steps}</CardBody>
          </Card>
          {data ? (
            <Card>
              <Rows>
                {data.people.map((entry) => (
                  <PersonRow
                    key={entry.profileId}
                    person={entry}
                    month={month}
                    href={`${base}/${entry.profileId}${month === current ? "" : `?month=${month}`}`}
                  />
                ))}
              </Rows>
              <CardHint>{c.hint}</CardHint>
            </Card>
          ) : (
            <Loading />
          )}
        </Stack>
      )}
    </Page>
  );
}

function PersonRow({
  person,
  month,
  href,
}: {
  person: RestMonth;
  month: string;
  href: string;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { written, missing, broken } = restStanding(
    person.days,
    month,
    localDay(),
  );
  const position = person.onBoard
    ? positionLabel(person.position, language)
    : c.left;
  return (
    <Row
      href={href}
      initials={initialsOf(person.name)}
      title={person.name}
      detail={[position, written ? c.written(written) : ""]
        .filter(Boolean)
        .join(" · ")}
      trailing={
        <>
          {broken.size ? (
            <Pill tone="danger">{c.broken(broken.size)}</Pill>
          ) : null}
          {!written ? (
            <Pill>{c.none}</Pill>
          ) : missing ? (
            <Pill tone="warning">{c.missing(missing)}</Pill>
          ) : person.agreement?.approvedAt ? (
            <Pill tone="success">{c.agreed}</Pill>
          ) : person.agreement?.confirmedAt ? (
            <Pill tone="info">{c.waiting}</Pill>
          ) : null}
        </>
      }
    />
  );
}
