"use client";

import {
  FileDown,
  Fuel,
  LifeBuoy,
  NotebookPen,
  Plus,
  Route,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button, TextButton } from "../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  Pill,
  Row,
  Rows,
} from "../../../../components/ui/Card";
import { MonthSteps } from "../../../../components/ui/MonthSteps";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../components/ui/State";
import { Stats } from "../../../../components/ui/Stats";
import { useShowMore } from "../../../../components/ui/useShowMore";
import { formatShortDay } from "../../../../lib/dates";
import { notify } from "../../../../lib/feedback";
import {
  drillLabels,
  durationText,
  litresText,
  logTitle,
  milesText,
  timesText,
} from "../../../../lib/logTexts";
import { refreshMemberData, useMemberData } from "../../../../lib/memberApi";
import { offerReload } from "../../../../lib/missingPart";
import { useMonth } from "../../../../lib/useMonth";
import {
  logTotals,
  minutesUnderway,
  monthlyDrills,
  type LogEntry,
  type LogKind,
  type YachtLog,
} from "../../../../lib/yachtLog";
import { YachtProblem } from "../YachtProblem";
import { LogDialog } from "./LogDialog";
import { LogWindow } from "./LogWindow";

const copy = {
  en: {
    title: "Logbook",
    yacht: "Yacht",
    add: "Add entry",
    voyages: (count: number) => (count === 1 ? "voyage" : "voyages"),
    distance: "sailed",
    time: "under way",
    fuel: "fuel taken",
    emptyTitle: "Your logbook begins here",
    emptyText:
      "Write down voyages, fuel, drills and whatever happens on board. Save every month as a PDF.",
    noneTitle: "Nothing written down this month",
    took: (count: number) =>
      count === 1 ? "1 person took part" : `${count} people took part`,
    drills: "Last drills",
    drillsHint: "Both are recommended once a month for everybody on board.",
    never: "Not yet",
    pdf: "Save the month as a PDF",
    preparing: "Preparing…",
    pdfFailed: "The PDF could not be created. Please try again.",
    hint: "This does not replace the official logbook your flag asks for.",
  },
  tr: {
    title: "Seyir defteri",
    yacht: "Yat",
    add: "Kayıt ekle",
    voyages: () => "seyir",
    distance: "gidilen yol",
    time: "seyirde",
    fuel: "alınan yakıt",
    emptyTitle: "Seyir defteriniz burada başlar",
    emptyText:
      "Seyirleri, yakıtı, tatbikatları ve yatta olup biteni yazın. Her ayı PDF olarak kaydedin.",
    noneTitle: "Bu ay henüz bir kayıt yok",
    took: (count: number) => `${count} kişi katıldı`,
    drills: "Son tatbikatlar",
    drillsHint: "İkisi de yattaki herkes için ayda bir kez önerilir.",
    never: "Henüz yok",
    pdf: "Ayı PDF olarak kaydet",
    preparing: "Hazırlanıyor…",
    pdfFailed: "PDF oluşturulamadı. Lütfen yeniden deneyin.",
    hint: "Bayrağınızın istediği resmî gemi jurnalinin yerine geçmez.",
  },
} as const;

const icons: Record<LogKind, LucideIcon> = {
  voyage: Route,
  fuel: Fuel,
  drill: LifeBuoy,
  incident: TriangleAlert,
  note: NotebookPen,
};

/** The logbook of a yacht, month by month. */
export function LogbookPage() {
  const yachtId = String(useParams()?.id || "");
  const { month, current, show } = useMonth(`/yachts/${yachtId}/logbook`);
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<YachtLog>(
    `/api/yachts/${yachtId}/logbook?month=${month}`,
  );
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const renew = () => refreshMemberData(`/api/yachts/${yachtId}`);
  // While another month is on its way its place is there already.
  const first = data?.firstMonth ?? null;
  const addButton = (
    <Button tone="primary" icon={Plus} onClick={() => setAdding(true)}>
      {c.add}
    </Button>
  );

  if (error && !data) {
    return (
      <Page width="narrow">
        <YachtProblem error={error} onRetry={() => void reload()} />
      </Page>
    );
  }
  const opened = data?.entries.find(({ id }) => id === openId);
  const isEmpty = data && !first;

  return (
    <Page width="narrow" busy={!data}>
      <PageHeader
        title={c.title}
        back={{
          href: `/yachts/${yachtId}`,
          label: data?.yacht.name || c.yacht,
        }}
        actions={data && !isEmpty ? addButton : null}
      />
      {isEmpty ? (
        <EmptyState icon={Route} title={c.emptyTitle} action={addButton}>
          {c.emptyText}
        </EmptyState>
      ) : (
        <Stack>
          <Card>
            <CardBody>
              <MonthSteps
                month={month}
                first={data ? first : month}
                last={current}
                onChange={show}
              />
              {data?.entries.length ? <Totals entries={data.entries} /> : null}
            </CardBody>
          </Card>
          {!data ? (
            <Loading />
          ) : data.entries.length ? (
            <Entries data={data} onOpen={setOpenId} />
          ) : (
            <EmptyState icon={NotebookPen} title={c.noneTitle} />
          )}
          {data && (data.lastDrills.fire || data.lastDrills.abandon_ship) ? (
            <Card title={c.drills}>
              <Rows>
                {monthlyDrills.map((drill) => (
                  <Row
                    key={drill}
                    icon={LifeBuoy}
                    title={drillLabels[drill][language]}
                    trailing={<LastDrill day={data.lastDrills[drill]} />}
                  />
                ))}
              </Rows>
              <CardHint>{c.drillsHint}</CardHint>
            </Card>
          ) : null}
          <CardHint>{c.hint}</CardHint>
        </Stack>
      )}
      {adding && data ? (
        <LogDialog
          data={data}
          onClose={() => setAdding(false)}
          onSaved={(day) => {
            show(day.slice(0, 7));
            renew();
          }}
        />
      ) : null}
      {opened && data ? (
        <LogWindow
          data={data}
          entry={opened}
          onClose={() => setOpenId(null)}
          onChanged={renew}
        />
      ) : null}
    </Page>
  );
}

function Totals({ entries }: { entries: readonly LogEntry[] }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { voyages, distance, minutes, fuel } = logTotals(entries);
  if (!voyages && !fuel) return null;
  return (
    <Stats
      items={[
        voyages ? { label: c.voyages(voyages), value: voyages } : null,
        distance
          ? { label: c.distance, value: milesText(distance, language) }
          : null,
        minutes
          ? { label: c.time, value: durationText(minutes, language) }
          : null,
        fuel ? { label: c.fuel, value: litresText(fuel, language) } : null,
      ]}
    />
  );
}

function LastDrill({ day }: { day: string | undefined }) {
  const { language } = useLanguage();
  const c = copy[language];
  if (!day) return <Pill tone="warning">{c.never}</Pill>;
  const age = (Date.now() - Date.parse(day)) / (24 * 60 * 60 * 1000);
  return (
    <Pill tone={age > 32 ? "warning" : "success"}>
      {formatShortDay(day, language)}
    </Pill>
  );
}

function Entries({
  data,
  onOpen,
}: {
  data: YachtLog;
  onOpen: (id: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { shown, more } = useShowMore(data.entries);
  const [preparing, setPreparing] = useState(false);

  async function save() {
    setPreparing(true);
    try {
      const { downloadLogPdf } = await import("../../../../lib/logPdf");
      await downloadLogPdf(data, language);
    } catch (error) {
      if (!offerReload(error)) notify.error(c.pdfFailed);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <Card>
      <Rows>
        {shown.map((entry) => {
          const minutes = minutesUnderway(entry);
          return (
            <Row
              key={entry.id}
              icon={icons[entry.kind]}
              photo={entry.photos[0]?.link}
              tone={entry.kind === "incident" ? "danger" : undefined}
              title={logTitle(entry, language)}
              detail={[
                timesText(entry, language),
                entry.kind === "voyage" && entry.distance
                  ? milesText(entry.distance, language)
                  : "",
                entry.kind === "voyage" && minutes
                  ? durationText(minutes, language)
                  : "",
                entry.kind === "fuel" ? entry.toPlace : "",
                entry.kind === "drill" && entry.takingPart.length
                  ? c.took(entry.takingPart.length)
                  : "",
                entry.kind === "note" || entry.kind === "incident"
                  ? entry.createdBy
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={<Pill>{formatShortDay(entry.day, language)}</Pill>}
              onClick={() => onOpen(entry.id)}
            />
          );
        })}
      </Rows>
      <CardFooter>
        {more}
        <TextButton
          icon={FileDown}
          disabled={preparing}
          onClick={() => void save()}
        >
          {preparing ? c.preparing : c.pdf}
        </TextButton>
      </CardFooter>
    </Card>
  );
}
