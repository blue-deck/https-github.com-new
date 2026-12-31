"use client";

import {
  CircleCheck,
  FileDown,
  Plus,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button, TextButton } from "../../../../components/ui/Button";
import { Card, CardFooter, Rows } from "../../../../components/ui/Card";
import { SearchInput, Segments } from "../../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import {
  EmptyState,
  ErrorState,
  Loading,
} from "../../../../components/ui/State";
import { useShowMore } from "../../../../components/ui/useShowMore";
import { WorkRow } from "../../../../components/WorkRow";
import { failureText } from "../../../../lib/failureText";
import { notify } from "../../../../lib/feedback";
import {
  memberApi,
  refreshMemberData,
  useMemberData,
} from "../../../../lib/memberApi";
import { offerReload } from "../../../../lib/missingPart";
import { hasWords } from "../../../../lib/searchText";
import { departmentLabel } from "../../../../lib/yachtLabels";
import { placeLabel } from "../../../../lib/yachtPlaces";
import {
  sortWork,
  type WorkKind,
  type WorkOrder,
  type YachtWorkList,
} from "../../../../lib/yachtWork";
import { YachtProblem } from "../YachtProblem";
import { WorkDialog } from "./WorkDialog";

const copy = {
  en: {
    title: "Defects and work",
    yacht: "Yacht",
    report: "Report a defect",
    add: "Add work",
    filter: "Show",
    open: "Open",
    mine: "Mine",
    done: "Done",
    search: "Search",
    nothing: "Nothing matches your search.",
    pdf: "Save the list as a PDF",
    preparing: "Preparing…",
    pdfFailed: "The PDF could not be created. Please try again.",
    older: "Show older ones",
    openEmpty: "Everything is in order",
    openEmptyText:
      "Whoever finds a defect takes a photo and reports it here. Everybody on board sees who takes care of it.",
    mineEmpty: "Nothing is waiting for you",
    mineEmptyText: "Work that you take on or that is given to you stands here.",
    doneEmpty: "Nothing finished yet",
    doneEmptyText: "Finished work stays here with its photos and notes.",
  },
  tr: {
    title: "Arızalar ve işler",
    yacht: "Yat",
    report: "Arıza bildir",
    add: "İş ekle",
    filter: "Göster",
    open: "Açık",
    mine: "Benim",
    done: "Biten",
    search: "Ara",
    nothing: "Aramanıza uyan kayıt yok.",
    pdf: "Listeyi PDF olarak kaydet",
    preparing: "Hazırlanıyor…",
    pdfFailed: "PDF oluşturulamadı. Lütfen yeniden deneyin.",
    older: "Daha eskileri göster",
    openEmpty: "Her şey yolunda",
    openEmptyText:
      "Bir sorun gören fotoğrafını çekip buradan bildirir. Kimin ilgilendiğini yattaki herkes görür.",
    mineEmpty: "Sizi bekleyen iş yok",
    mineEmptyText: "Üstlendiğiniz ya da size verilen işler burada durur.",
    doneEmpty: "Henüz biten iş yok",
    doneEmptyText: "Biten işler fotoğrafları ve notlarıyla burada kalır.",
  },
} as const;

const views = ["open", "mine", "done"] as const;
type View = (typeof views)[number];

const searchFrom = 8;

/** Defects and work of a yacht, shared by everybody on board. */
export function WorkPage() {
  const yachtId = String(useParams()?.id || "");
  const requested = useSearchParams().get("show");
  const view = views.find((item) => item === requested) || "open";
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<YachtWorkList>(
    `/api/yachts/${yachtId}/work`,
    { refreshSeconds: 60 },
  );
  const [adding, setAdding] = useState<WorkKind | null>(null);
  const [query, setQuery] = useState("");
  const base = `/yachts/${yachtId}/work`;

  if (!data) {
    return (
      <Page width="narrow" busy={!error}>
        {error ? (
          <YachtProblem error={error} onRetry={() => void reload()} />
        ) : (
          <>
            <PageHeader
              title={c.title}
              back={{ href: `/yachts/${yachtId}`, label: c.yacht }}
            />
            <Loading />
          </>
        )}
      </Page>
    );
  }

  const mine = data.open.filter(
    ({ personId }) => personId && personId === data.me.profileId,
  );
  const counts: Record<View, number> = {
    open: data.open.length,
    mine: mine.length,
    done: data.finished,
  };
  const listed = view === "mine" ? mine : data.open;
  const found = sortWork(listed).filter((work) =>
    hasWords(
      [
        `#${work.number}`,
        work.title,
        placeLabel(work.place, language),
        departmentLabel(work.department, language),
        work.personName,
      ].join(" "),
      query,
    ),
  );
  const empty = {
    open: { icon: CircleCheck, title: c.openEmpty, text: c.openEmptyText },
    mine: { icon: CircleCheck, title: c.mineEmpty, text: c.mineEmptyText },
    done: { icon: Wrench, title: c.doneEmpty, text: c.doneEmptyText },
  }[view];
  const actions = (
    <>
      <Button icon={Plus} onClick={() => setAdding("work")}>
        {c.add}
      </Button>
      <Button
        tone="primary"
        icon={TriangleAlert}
        onClick={() => setAdding("defect")}
      >
        {c.report}
      </Button>
    </>
  );

  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        back={{ href: `/yachts/${yachtId}`, label: data.yacht.name || c.yacht }}
        actions={actions}
      />
      <Stack>
        <Segments
          label={c.filter}
          value={view}
          options={views.map((value) => ({
            value,
            label: c[value],
            count: counts[value],
          }))}
          onChange={(value) =>
            window.history.replaceState(
              null,
              "",
              value === "open" ? base : `${base}?show=${value}`,
            )
          }
        />
        {!counts[view] ? (
          <EmptyState icon={empty.icon} title={empty.title}>
            {empty.text}
          </EmptyState>
        ) : view === "done" ? (
          <FinishedWork yachtId={yachtId} base={base} />
        ) : (
          <>
            {listed.length > searchFrom || query ? (
              <SearchInput label={c.search} value={query} onChange={setQuery} />
            ) : null}
            {found.length ? (
              <OpenWork
                // Another list begins at its top again.
                key={view}
                work={found}
                base={base}
                footer={<WorkPdf list={data} work={found} />}
              />
            ) : (
              <p>{c.nothing}</p>
            )}
          </>
        )}
      </Stack>
      {adding ? (
        <WorkDialog
          help={{ ...data, yachtId }}
          kind={adding}
          department={data.me.department}
          onClose={() => setAdding(null)}
          onSaved={(id) => {
            refreshMemberData(`/api/yachts/${yachtId}`);
            router.prefetch(`${base}/${id}`);
          }}
        />
      ) : null}
    </Page>
  );
}

function OpenWork({
  work,
  base,
  footer,
}: {
  work: WorkOrder[];
  base: string;
  footer: React.ReactNode;
}) {
  const { shown, more } = useShowMore(work);
  return (
    <Card>
      <Rows>
        {shown.map((entry) => (
          <WorkRow key={entry.id} work={entry} href={`${base}/${entry.id}`} />
        ))}
      </Rows>
      <CardFooter>
        {more}
        {footer}
      </CardFooter>
    </Card>
  );
}

/** Finished work, the latest first; older ones are loaded when asked for. */
function FinishedWork({ yachtId, base }: { yachtId: string; base: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const address = `/api/yachts/${yachtId}/work?finished=1`;
  const { data, error, reload } = useMemberData<{ work: WorkOrder[] }>(address);
  const [older, setOlder] = useState<{ work: WorkOrder[]; more: boolean }>({
    work: [],
    more: true,
  });
  const [loading, setLoading] = useState(false);

  if (!data) {
    return error ? <ErrorState onRetry={() => void reload()} /> : <Loading />;
  }
  const known = new Map(
    [...data.work, ...older.work].map((entry) => [entry.id, entry]),
  );
  const work = [...known.values()];
  // A page that is not full was the last one.
  const mayHaveMore = older.more && data.work.length >= 50;

  async function loadOlder() {
    setLoading(true);
    try {
      const last = work[work.length - 1].doneAt || "";
      const answer = await memberApi<{ work: WorkOrder[] }>(
        `${address}&before=${encodeURIComponent(last)}`,
      );
      setOlder({
        work: [...older.work, ...answer.work],
        more: answer.work.length >= 50,
      });
    } catch (failure) {
      notify.error(failureText(failure, language));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <Rows>
        {work.map((entry) => (
          <WorkRow key={entry.id} work={entry} href={`${base}/${entry.id}`} />
        ))}
      </Rows>
      {mayHaveMore ? (
        <CardFooter>
          <Button
            tone="quiet"
            wide
            pending={loading}
            onClick={() => void loadOlder()}
          >
            {c.older}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}

/** The list for a shipyard or an owner. */
function WorkPdf({ list, work }: { list: YachtWorkList; work: WorkOrder[] }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [preparing, setPreparing] = useState(false);

  async function save() {
    setPreparing(true);
    try {
      const { downloadWorkPdf } = await import("../../../../lib/workPdf");
      await downloadWorkPdf(list.yacht.name, work, language);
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
