"use client";

import {
  Cog,
  Compass,
  FileDown,
  ReceiptText,
  Users,
  Wrench,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button } from "../../../../components/ui/Button";
import { Card, CardBody, Row, Rows } from "../../../../components/ui/Card";
import { MonthSteps } from "../../../../components/ui/MonthSteps";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { Loading } from "../../../../components/ui/State";
import { notify } from "../../../../lib/feedback";
import { durationText, litresText, milesText } from "../../../../lib/logTexts";
import { useMemberData } from "../../../../lib/memberApi";
import { offerReload } from "../../../../lib/missingPart";
import { formatMoney } from "../../../../lib/numbers";
import { useMonth } from "../../../../lib/useMonth";
import { totalsByCurrency } from "../../../../lib/yachtExpenses";
import { logTotals } from "../../../../lib/yachtLog";
import type { YachtReport } from "../../../../lib/yachtReport";
import { YachtProblem } from "../YachtProblem";

const copy = {
  en: {
    title: "Monthly report",
    yacht: "Yacht",
    save: "Save as a PDF",
    log: "Voyages",
    voyages: (count: number) => (count === 1 ? "1 voyage" : `${count} voyages`),
    fuel: (litres: string) => `${litres} of fuel`,
    noLog: "No voyage was written down",
    care: "Maintenance",
    done: (count: number) => (count === 1 ? "1 done" : `${count} done`),
    due: (count: number) => `${count} coming up`,
    work: "Defects and work",
    finished: (count: number) => `${count} finished`,
    open: (count: number) => `${count} still open`,
    money: "Expenses",
    noMoney: "Nothing was spent",
    crew: "Crew",
    people: (count: number) => (count === 1 ? "1 person" : `${count} people`),
    failed: "The PDF could not be created. Please try again.",
  },
  tr: {
    title: "Aylık rapor",
    yacht: "Yat",
    save: "PDF olarak kaydet",
    log: "Seyirler",
    voyages: (count: number) => `${count} seyir`,
    fuel: (litres: string) => `${litres} yakıt`,
    noLog: "Yazılan bir seyir yok",
    care: "Bakım",
    done: (count: number) => `${count} bakım yapıldı`,
    due: (count: number) => `${count} bakım yaklaştı`,
    work: "Arızalar ve işler",
    finished: (count: number) => `${count} iş bitti`,
    open: (count: number) => `${count} iş açık`,
    money: "Masraflar",
    noMoney: "Yazılan bir masraf yok",
    crew: "Mürettebat",
    people: (count: number) => `${count} kişi`,
    failed: "PDF oluşturulamadı. Lütfen yeniden deneyin.",
  },
} as const;

/** What happened on a yacht in one month, ready for its owner. */
export function ReportPage() {
  const yachtId = String(useParams()?.id || "");
  const base = `/yachts/${yachtId}`;
  const { month, current, show } = useMonth(`${base}/report`);
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<YachtReport>(
    `/api/yachts/${yachtId}/report?month=${month}`,
  );
  const [preparing, setPreparing] = useState(false);

  if (error && !data) {
    return (
      <Page width="narrow">
        <YachtProblem error={error} onRetry={() => void reload()} />
      </Page>
    );
  }

  async function save(report: YachtReport) {
    setPreparing(true);
    try {
      const { downloadReportPdf } = await import("../../../../lib/reportPdf");
      await downloadReportPdf(report, language);
    } catch (problem) {
      if (!offerReload(problem)) notify.error(c.failed);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <Page width="narrow" busy={!data}>
      <PageHeader
        title={c.title}
        back={{ href: base, label: data?.yacht.name || c.yacht }}
        actions={
          data ? (
            <Button
              tone="primary"
              icon={FileDown}
              pending={preparing}
              onClick={() => void save(data)}
            >
              {c.save}
            </Button>
          ) : null
        }
      />
      <Stack>
        <Card>
          <CardBody>
            <MonthSteps
              month={month}
              first="2020-01"
              last={current}
              onChange={show}
            />
          </CardBody>
        </Card>
        {data ? <Parts report={data} base={base} /> : <Loading />}
      </Stack>
    </Page>
  );
}

function Parts({ report, base }: { report: YachtReport; base: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { voyages, distance, minutes, fuel } = logTotals(report.log);
  const line = (...parts: Array<string | false | 0>) =>
    parts.filter(Boolean).join(" · ");
  return (
    <Card>
      <Rows>
        <Row
          href={`${base}/logbook?month=${report.month}`}
          icon={Compass}
          title={c.log}
          detail={
            line(
              voyages && c.voyages(voyages),
              distance && milesText(distance, language),
              minutes && durationText(minutes, language),
              fuel && c.fuel(litresText(fuel, language)),
            ) || c.noLog
          }
        />
        <Row
          href={`${base}/maintenance`}
          icon={Cog}
          title={c.care}
          detail={line(
            c.done(report.servicesDone.length),
            report.servicesDue.length && c.due(report.servicesDue.length),
          )}
        />
        <Row
          href={`${base}/work`}
          icon={Wrench}
          title={c.work}
          detail={line(
            c.finished(report.workDone.length),
            c.open(report.workOpen.length),
          )}
        />
        <Row
          href={`${base}/expenses?month=${report.month}`}
          icon={ReceiptText}
          title={c.money}
          detail={
            line(
              ...totalsByCurrency(report.expenses).map(({ amount, currency }) =>
                formatMoney(amount, currency, language),
              ),
            ) || c.noMoney
          }
        />
        <Row
          href={`${base}/crew`}
          icon={Users}
          title={c.crew}
          detail={c.people(report.crew.length)}
        />
      </Rows>
    </Card>
  );
}
