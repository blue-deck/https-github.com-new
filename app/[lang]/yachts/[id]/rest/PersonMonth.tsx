"use client";

import { FileDown, NotebookPen } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button, TextButton } from "../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  Facts,
} from "../../../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { Stats } from "../../../../components/ui/Stats";
import { localDay } from "../../../../lib/checklists";
import { formatMoment } from "../../../../lib/dates";
import { failureText } from "../../../../lib/failureText";
import { notify } from "../../../../lib/feedback";
import { memberApi } from "../../../../lib/memberApi";
import { offerReload } from "../../../../lib/missingPart";
import {
  restOf,
  restStanding,
  type RestDay,
  type RestMonth,
  type YachtRest,
} from "../../../../lib/restHours";
import {
  restHoursText,
  ruleTexts,
  weekdayText,
  workText,
} from "../../../../lib/restTexts";
import { positionLabel } from "../../../../lib/yachtLabels";
import { RestBar } from "./RestBar";
import styles from "./rest.module.css";
import { RestDayDialog } from "./RestDayDialog";

const copy = {
  en: {
    title: "Hours of rest",
    write: "Write down hours",
    worked: "worked",
    missing: "days missing",
    broken: "days too short",
    unknown: "Not written down",
    by: (name: string) => `by ${name}`,
    agree: "The month",
    confirmed: "Confirmed by the crew member",
    approved: "Approved by the captain",
    notYet: "Not yet",
    confirm: "My hours are right",
    approve: "Approve the month",
    done: "Saved.",
    again: "Whoever changes a day later has to confirm the month again.",
    pdf: "Save the month as a PDF",
    preparing: "Preparing…",
    pdfFailed: "The PDF could not be created. Please try again.",
    rules:
      "Counted by the Maritime Labour Convention: at least 10 hours of rest within 24 hours, 6 of them without a break, and 77 hours within 7 days. The rules of your flag may differ. Keep the signed PDF of every month for at least a year.",
  },
  tr: {
    title: "Dinlenme saatleri",
    write: "Saatleri yaz",
    worked: "çalışma",
    missing: "eksik gün",
    broken: "yetersiz gün",
    unknown: "Yazılmadı",
    by: (name: string) => `yazan: ${name}`,
    agree: "Ay sonu onayı",
    confirmed: "Çalışan onayladı",
    approved: "Kaptan onayladı",
    notYet: "Henüz değil",
    confirm: "Saatlerim doğru",
    approve: "Ayı onayla",
    done: "Kaydedildi.",
    again: "Sonradan bir gün değişirse ayın yeniden onaylanması gerekir.",
    pdf: "Ayı PDF olarak kaydet",
    preparing: "Hazırlanıyor…",
    pdfFailed: "PDF oluşturulamadı. Lütfen yeniden deneyin.",
    rules:
      "Denizcilik Çalışma Sözleşmesi’ne göre hesaplanır: 24 saat içinde 6 saati kesintisiz en az 10 saat, 7 gün içinde en az 77 saat dinlenme. Bayrağınızın kuralı farklı olabilir. Her ayın imzalı PDF’ini en az bir yıl saklayın.",
  },
} as const;

/** One month of one person, day by day. */
export function PersonMonth({
  data,
  person,
  steps,
  back,
  onChanged,
}: {
  data: YachtRest;
  person: RestMonth;
  steps: ReactNode;
  back: { href: string; label: string };
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [openDay, setOpenDay] = useState<string | null>(null);
  const isOwn = person.profileId === data.me.profileId;
  const { known, days, broken, written, missing } = restStanding(
    person.days,
    data.month,
    localDay(),
  );
  const worked = days.reduce(
    (all, day) => all + (known.has(day) ? 24 - restOf(known.get(day)!) : 0),
    0,
  );
  const newestFirst = [...days].reverse();
  // Mostly somebody writes down today, or the day that was forgotten.
  const next = newestFirst.find((day) => !known.has(day)) || newestFirst[0];

  return (
    <Page width="narrow">
      <PageHeader
        title={isOwn ? c.title : person.name}
        description={
          isOwn ? undefined : positionLabel(person.position, language)
        }
        back={back}
        actions={
          next ? (
            <Button
              tone="primary"
              icon={NotebookPen}
              onClick={() => setOpenDay(next)}
            >
              {c.write}
            </Button>
          ) : null
        }
      />
      <Stack>
        <Card>
          <CardBody>
            {steps}
            {written ? (
              <Stats
                items={[
                  { label: c.worked, value: restHoursText(worked, language) },
                  missing ? { label: c.missing, value: missing } : null,
                  { label: c.broken, value: broken.size },
                ]}
              />
            ) : null}
          </CardBody>
        </Card>
        <Card>
          <ul className={styles.days}>
            {newestFirst.map((day) => {
              const entry = person.days.find((one) => one.day === day);
              return (
                <li key={day}>
                  <button
                    type="button"
                    className={styles.day}
                    onClick={() => setOpenDay(day)}
                  >
                    <DayLine
                      day={day}
                      entry={entry}
                      problems={(broken.get(day) || []).map(
                        (rule) => ruleTexts[rule][language],
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
          <CardFooter>
            <RestPdf data={data} person={person} />
          </CardFooter>
        </Card>
        {written ? (
          <Agreement
            data={data}
            person={person}
            isOwn={isOwn}
            onChanged={onChanged}
          />
        ) : null}
        <CardHint>{c.rules}</CardHint>
      </Stack>
      {openDay ? (
        <RestDayDialog
          key={openDay}
          yachtId={data.yacht.id}
          person={person}
          day={openDay}
          onClose={() => setOpenDay(null)}
          onSaved={onChanged}
        />
      ) : null}
    </Page>
  );
}

function DayLine({
  day,
  entry,
  problems,
}: {
  day: string;
  entry: RestDay | undefined;
  problems: string[];
}) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <>
      <strong>{weekdayText(day, language)}</strong>
      <RestBar work={entry?.work} />
      <em>{entry ? restHoursText(restOf(entry.work), language) : "–"}</em>
      <small>
        <span>{entry ? workText(entry.work, language) : c.unknown}</span>
        {entry?.note ? <span>{entry.note}</span> : null}
        {entry?.changedBy ? <span>{c.by(entry.changedBy)}</span> : null}
        {problems.map((problem) => (
          <b key={problem}>{problem}</b>
        ))}
      </small>
    </>
  );
}

/** At the end of a month both sides agree to it. */
function Agreement({
  data,
  person,
  isOwn,
  onChanged,
}: {
  data: YachtRest;
  person: RestMonth;
  isOwn: boolean;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [saving, setSaving] = useState(false);
  const {
    confirmedAt = null,
    approvedAt = null,
    approvedBy = "",
  } = person.agreement || {};
  const mayAgree = (isOwn && !confirmedAt) || (data.isCaptain && !approvedAt);

  async function agree() {
    setSaving(true);
    try {
      await memberApi(`/api/yachts/${data.yacht.id}/rest`, {
        method: "POST",
        body: { profileId: person.profileId, month: data.month },
      });
      notify.success(c.done);
      onChanged();
    } catch (error) {
      notify.error(failureText(error, language));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={c.agree}>
      <CardBody>
        <Facts
          items={[
            {
              label: c.confirmed,
              value: confirmedAt
                ? formatMoment(confirmedAt, language)
                : c.notYet,
            },
            {
              label: c.approved,
              value: approvedAt
                ? [approvedBy, formatMoment(approvedAt, language)]
                    .filter(Boolean)
                    .join(", ")
                : c.notYet,
            },
          ]}
        />
        {mayAgree ? (
          <Button wide pending={saving} onClick={() => void agree()}>
            {isOwn ? c.confirm : c.approve}
          </Button>
        ) : null}
      </CardBody>
      <CardHint>{c.again}</CardHint>
    </Card>
  );
}

function RestPdf({ data, person }: { data: YachtRest; person: RestMonth }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [preparing, setPreparing] = useState(false);

  async function save() {
    setPreparing(true);
    try {
      const { downloadRestPdf } = await import("../../../../lib/restPdf");
      await downloadRestPdf(data, person, language);
    } catch (error) {
      if (!offerReload(error)) notify.error(c.pdfFailed);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <TextButton
      icon={FileDown}
      disabled={preparing}
      onClick={() => void save()}
    >
      {preparing ? c.preparing : c.pdf}
    </TextButton>
  );
}
