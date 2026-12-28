"use client";

import { ClipboardCheck, Download } from "lucide-react";
import { useState } from "react";
import {
  completeChecklistsPerRequest,
  localDay,
  type ChecklistRecord,
  type FinishedChecklist,
} from "../../lib/checklists";
import { formatMoment, formatMonth } from "../../lib/dates";
import { notify } from "../../lib/feedback";
import { memberApi, useMemberData } from "../../lib/memberApi";
import { offerReload } from "../../lib/missingPart";
import { useLanguage } from "../LanguageProvider";
import { TextButton } from "../ui/Button";
import { CardFooter, CardSection, Row, Rows } from "../ui/Card";
import { ErrorState, Loading } from "../ui/State";
import { useShowMore } from "../ui/useShowMore";

const copy = {
  en: {
    pdf: "PDF",
    pdfOf: (month: string) => `Save ${month} as PDF`,
    preparing: "Preparing…",
    failed: "The PDF could not be created. Please try again.",
  },
  tr: {
    pdf: "PDF",
    pdfOf: (month: string) => `${month} listelerini PDF olarak kaydet`,
    preparing: "Hazırlanıyor…",
    failed: "PDF oluşturulamadı. Lütfen tekrar deneyin.",
  },
} as const;

/**
 * Finished checklists inside a card, month by month. `address` is where the
 * checklists come from, `base` the page below which each of them opens.
 */
export function DoneChecklists({
  address,
  base,
  detail,
}: {
  address: string;
  base: string;
  /** What stands in front of the time, such as who did the work. */
  detail: (checklist: FinishedChecklist) => string;
}) {
  const { language } = useLanguage();
  const { data, error, reload } = useMemberData<{
    checklists: FinishedChecklist[];
  }>(`${address}?finished=1`);
  const checklists = data?.checklists || [];
  const { shown, more } = useShowMore(checklists);

  if (!data) {
    return error ? (
      <ErrorState onRetry={() => void reload()} />
    ) : (
      <Loading inCard />
    );
  }
  return (
    <>
      {byMonth(shown).map(([month, group]) => (
        <CardSection
          key={month}
          title={formatMonth(month, language)}
          actions={
            <MonthPdf
              month={month}
              address={address}
              checklists={checklists.filter(
                (checklist) => monthOf(checklist) === month,
              )}
            />
          }
        >
          <Rows>
            {group.map((checklist) => (
              <Row
                key={checklist.id}
                href={`${base}/${checklist.id}`}
                icon={ClipboardCheck}
                tone="success"
                title={checklist.title}
                detail={[
                  detail(checklist),
                  formatMoment(checklist.completedAt, language),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            ))}
          </Rows>
        </CardSection>
      ))}
      {more ? <CardFooter>{more}</CardFooter> : null}
    </>
  );
}

function MonthPdf({
  month,
  address,
  checklists,
}: {
  month: string;
  address: string;
  checklists: FinishedChecklist[];
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [preparing, setPreparing] = useState(false);

  async function save() {
    setPreparing(true);
    try {
      const [complete, { downloadChecklistsPdf }] = await Promise.all([
        loadComplete(
          address,
          checklists.map((checklist) => checklist.id),
        ),
        import("../../lib/checklistPdf"),
      ]);
      await downloadChecklistsPdf(complete, language, month);
    } catch (error) {
      if (!offerReload(error)) notify.error(c.failed);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <TextButton
      icon={Download}
      aria-label={preparing ? undefined : c.pdfOf(formatMonth(month, language))}
      disabled={preparing}
      onClick={() => void save()}
    >
      {preparing ? c.preparing : c.pdf}
    </TextButton>
  );
}

/** Loads checklists with their tasks and photos, a few at a time. */
async function loadComplete(address: string, ids: string[]) {
  const loaded = new Map<string, ChecklistRecord>();
  for (
    let start = 0;
    start < ids.length;
    start += completeChecklistsPerRequest
  ) {
    const part = ids.slice(start, start + completeChecklistsPerRequest);
    const { checklists } = await memberApi<{ checklists: ChecklistRecord[] }>(
      `${address}?ids=${part.join(",")}`,
    );
    for (const checklist of checklists) loaded.set(checklist.id, checklist);
  }
  return ids.flatMap((id) => loaded.get(id) || []);
}

/** The month in which the work was finished, YYYY-MM. */
function monthOf(checklist: FinishedChecklist) {
  return localDay(new Date(checklist.completedAt || checklist.createdAt)).slice(
    0,
    7,
  );
}

function byMonth(checklists: readonly FinishedChecklist[]) {
  const months = new Map<string, FinishedChecklist[]>();
  for (const checklist of checklists) {
    const month = monthOf(checklist);
    months.set(month, [...(months.get(month) || []), checklist]);
  }
  return [...months];
}
