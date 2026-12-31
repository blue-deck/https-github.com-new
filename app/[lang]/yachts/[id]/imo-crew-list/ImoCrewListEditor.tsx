"use client";

import {
  Download,
  Eye,
  PencilLine,
  Plus,
  RefreshCw,
  Ship,
  Undo2,
} from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button, TextButton } from "../../../../components/ui/Button";
import { Card, initialsOf, Row, Rows } from "../../../../components/ui/Card";
import { Dialog } from "../../../../components/ui/Dialog";
import { FormError } from "../../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { Note } from "../../../../components/ui/State";
import {
  createEmptyImoCrewRow,
  fillImoBlanks,
  getImoCrewListFilename,
  IMO_CREW_LIST_MAX_ROWS,
  imoRowsToAdd,
  newerImoDetails,
  presentImoCrewListDraft,
  type ImoCrewListDraft,
  type ImoCrewRow,
} from "../../../../lib/imoCrewList";
import { offerReload } from "../../../../lib/missingPart";
import { saveFile } from "../../../../lib/saveFile";
import { useUnsavedChangesGuard } from "../../../../lib/useUnsavedChangesGuard";
import ImoCrewCellEditor from "./ImoCrewCellEditor";
import ImoCrewListPreviewDialog from "./ImoCrewListPreviewDialog";
import {
  changeCell,
  ImoCrewSheet,
  rowActions,
  sheetCells,
  type RowAction,
  type SheetCell,
} from "./ImoCrewSheet";
import styles from "./imoCrewList.module.css";
import { useSavedCrewList, type LoadedCrewList } from "./useSavedCrewList";

const copy = {
  en: {
    title: "IMO crew list",
    yacht: "Yacht",
    add: "Add crew",
    preview: "Preview",
    download: "Download PDF",
    prepared: "Filled in from your yacht and the crew on board.",
    saved: "All changes are saved.",
    saving: "Saving…",
    offline:
      "Your last changes are not saved yet. BlueDeck keeps trying; leave this page open.",
    refused:
      "Your last change could not be saved. Check it for unusual characters or dates and correct it.",
    changedTitle: "This list was changed on another device",
    changedText: "Your last changes here have not been saved.",
    openNewer: "Open the newer list",
    onBoard: (names: string, one: boolean) =>
      `${names} ${one ? "is" : "are"} on board but not on this list.`,
    addThem: "Add to the list",
    blanks: (names: string) =>
      `The BlueDeck profile has details that are still blank here: ${names}.`,
    fillIn: "Fill in the blanks",
    crewMember: "Crew member",
    fill: "Tap to fill in",
    voyage: "Vessel and voyage",
    complete: "Nothing missing",
    empty: (n: number) => (n === 1 ? "1 empty field" : `${n} empty fields`),
    details: "Fill in the details",
    undo: "Undo last removal",
    leaveTitle: "Leave this page?",
    leaveText: "Your last changes could not be saved yet and would be lost.",
    leave: "Leave page",
    stay: "Stay",
    letters:
      "Some characters cannot be printed. Use the Latin spelling shown in the travel document.",
    tooLong:
      "Some voyage details are too long to fit. Shorten them and try again.",
    pdfFailed:
      "The PDF could not be prepared. Check your connection and try again.",
  },
  tr: {
    title: "IMO mürettebat listesi",
    yacht: "Yat",
    add: "Kişi ekle",
    preview: "Önizleme",
    download: "PDF indir",
    prepared: "Yatınızın ve yattaki ekibin bilgileriyle dolduruldu.",
    saved: "Tüm değişiklikler kaydedildi.",
    saving: "Kaydediliyor…",
    offline:
      "Son değişiklikleriniz henüz kaydedilemedi. BlueDeck denemeye devam ediyor; bu sayfayı açık tutun.",
    refused:
      "Son değişikliğiniz kaydedilemedi. Alışılmadık bir karakter veya tarih olup olmadığına bakıp düzeltin.",
    changedTitle: "Bu liste başka bir cihazda değiştirildi",
    changedText: "Buradaki son değişiklikleriniz kaydedilmedi.",
    openNewer: "Yeni listeyi aç",
    onBoard: (names: string) => `${names} yatta ama bu listede yok.`,
    addThem: "Listeye ekle",
    blanks: (names: string) =>
      `Burada boş duran bazı bilgiler BlueDeck profilinde var: ${names}.`,
    fillIn: "Boşlukları doldur",
    crewMember: "Mürettebat",
    fill: "Dokunup doldurun",
    voyage: "Gemi ve sefer",
    complete: "Eksik yok",
    empty: (n: number) => `${n} boş alan`,
    details: "Bilgileri doldur",
    undo: "Son çıkarmayı geri al",
    leaveTitle: "Bu sayfadan çıkılsın mı?",
    leaveText:
      "Son değişiklikleriniz henüz kaydedilemedi, çıkarsanız kaybolur.",
    leave: "Sayfadan çık",
    stay: "Kal",
    letters:
      "Bazı karakterler yazdırılamıyor. Seyahat belgesindeki Latin harfli yazımı kullanın.",
    tooLong: "Bazı sefer bilgileri sayfaya sığmıyor. Kısaltıp yeniden deneyin.",
    pdfFailed: "PDF hazırlanamadı. Bağlantınızı kontrol edip yeniden deneyin.",
  },
} as const;

export default function ImoCrewListEditor({
  yachtId,
  path,
  loaded,
  onSaved,
  onReload,
}: {
  yachtId: string;
  path: string;
  loaded: LoadedCrewList;
  onSaved: (draft: ImoCrewListDraft, revision: number) => void;
  onReload: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const list = useSavedCrewList({ path, loaded, onSaved });
  const { draft, change } = list;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"preview" | "download" | null>(null);
  const [preview, setPreview] = useState<Blob | null>(null);
  const [removed, setRemoved] = useState<{ row: ImoCrewRow; index: number }>();
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [openCell, setOpenCell] = useState<string | null>(null);
  const [compact, setCompact] = useState(false);
  const [scale, setScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(0);
  const frameRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const previewButtonRef = useRef<HTMLButtonElement>(null);
  const returningFocus = useRef(false);

  const { current: today } = loaded;
  const onBoard = useMemo(() => presentImoCrewListDraft(today), [today]);
  const missing = imoRowsToAdd(draft, onBoard).filter(
    (row) => row.fullName && !leftOut.includes(row.id),
  );
  const fillable = draft.crew.filter(
    (member) => fillImoBlanks(member, onBoard) !== member,
  );
  const cells = useMemo(() => sheetCells(draft, language), [draft, language]);
  const cellIndex = cells.findIndex((cell) => cell.id === openCell);
  const cell = cells[cellIndex];
  const rowIndex = draft.crew.findIndex((row) => row.id === openRow);
  const row = draft.crew[rowIndex];

  useUnsavedChangesGuard(list.problem !== null, {
    title: c.leaveTitle,
    message: c.leaveText,
    confirmLabel: c.leave,
    cancelLabel: c.stay,
  });

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const sheet = formRef.current;
    if (!frame || !sheet) return;
    const small = window.matchMedia("(max-width: 1100px)");
    const measure = () => {
      setCompact(small.matches);
      setScale(small.matches ? Math.min(1, frame.clientWidth / 1120) : 1);
      setSheetHeight(sheet.offsetHeight);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(sheet);
    small.addEventListener("change", measure);
    measure();
    return () => {
      observer.disconnect();
      small.removeEventListener("change", measure);
    };
  }, []);

  /** Closing gives the focus back to the cell, which must not open it again. */
  function showCell(cellId: string | null) {
    returningFocus.current = true;
    setOpenCell(cellId);
    window.setTimeout(() => {
      returningFocus.current = false;
    }, 0);
  }

  /** Begins with what is still empty. */
  function fillIn(own: SheetCell[]) {
    setOpenRow(null);
    setOpenCell((own.find(({ value }) => !value) || own[0]).id);
  }

  function saveCell(value: string, direction: -1 | 0 | 1) {
    if (cell && value !== cell.value) {
      change((current) => changeCell(current, cell, value));
    }
    showCell(direction ? cells[cellIndex + direction]?.id || null : null);
  }

  function addCrew() {
    const added = createEmptyImoCrewRow();
    const firstCell = `crew-${added.id}-fullName`;
    change((current) => ({ ...current, crew: [...current.crew, added] }));
    if (compact) setOpenCell(firstCell);
    else {
      requestAnimationFrame(() => document.getElementById(firstCell)?.focus());
    }
  }

  function changeRow(action: RowAction, rowId: string) {
    const index = draft.crew.findIndex((member) => member.id === rowId);
    const member = draft.crew[index];
    setOpenRow(null);
    if (!member) return;
    if (action === "update") {
      const newer = newerImoDetails(member, onBoard);
      change((current) => ({
        ...current,
        crew: current.crew.map((item) =>
          item.id === rowId ? { ...item, ...newer } : item,
        ),
      }));
      return;
    }
    if (action === "remove") {
      setRemoved({ row: member, index });
      setLeftOut((ids) => [...ids, rowId]);
      change((current) => ({
        ...current,
        crew: current.crew.filter((item) => item.id !== rowId),
      }));
      return;
    }
    const target = index + (action === "up" ? -1 : 1);
    change((current) => {
      const crew = [...current.crew];
      [crew[index], crew[target]] = [crew[target], crew[index]];
      return { ...current, crew };
    });
  }

  function undoRemoval() {
    if (!removed) return;
    change((current) => {
      const crew = [...current.crew];
      crew.splice(Math.min(removed.index, crew.length), 0, removed.row);
      return { ...current, crew };
    });
    setRemoved(undefined);
  }

  async function makePdf(purpose: "preview" | "download") {
    if (busy || !formRef.current?.reportValidity()) return;
    setBusy(purpose);
    setError("");
    try {
      const { createImoCrewListPdf } =
        await import("../../../../lib/imoCrewListPdf");
      const pdf = await createImoCrewListPdf(draft);
      if (purpose === "preview") setPreview(pdf);
      else {
        void saveFile(pdf, getImoCrewListFilename(today.voyage.shipName));
      }
    } catch (problem) {
      if (offerReload(problem)) return;
      const message = problem instanceof Error ? problem.message : "";
      setError(
        message.includes("Latin spelling")
          ? c.letters
          : message.includes("too long")
            ? c.tooLong
            : c.pdfFailed,
      );
    } finally {
      setBusy(null);
    }
  }

  const full = draft.crew.length >= IMO_CREW_LIST_MAX_ROWS;
  const cellsOf = (rowId?: string) =>
    cells.filter((item) => item.rowId === rowId);
  const emptyCells = (own: SheetCell[]) => {
    const empty = own.filter(({ value }) => !value).length;
    return empty ? c.empty(empty) : c.complete;
  };
  const status = list.unsaved
    ? c.saving
    : list.neverSaved
      ? c.prepared
      : c.saved;

  return (
    <Page width="full">
      <PageHeader
        title={c.title}
        description={list.problem ? null : <span role="status">{status}</span>}
        back={{
          href: `/yachts/${yachtId}`,
          label: today.voyage.shipName || c.yacht,
        }}
        actions={
          <>
            <Button icon={Plus} onClick={addCrew} disabled={full}>
              {c.add}
            </Button>
            <Button
              ref={previewButtonRef}
              icon={Eye}
              pending={busy === "preview"}
              disabled={busy !== null}
              onClick={() => void makePdf("preview")}
            >
              {c.preview}
            </Button>
            <Button
              tone="primary"
              icon={Download}
              pending={busy === "download"}
              disabled={busy !== null}
              onClick={() => void makePdf("download")}
            >
              {c.download}
            </Button>
          </>
        }
      />
      <Stack>
        {list.problem === "offline" ? (
          <Note tone="warning">{c.offline}</Note>
        ) : null}
        {list.problem === "refused" ? (
          <Note tone="warning">{c.refused}</Note>
        ) : null}
        {list.problem === "changed" ? (
          <Note
            tone="warning"
            title={c.changedTitle}
            actions={
              <TextButton
                onClick={() => {
                  list.giveUp();
                  onReload();
                }}
              >
                {c.openNewer}
              </TextButton>
            }
          >
            {c.changedText}
          </Note>
        ) : null}
        <FormError message={error} />
        {missing.length && !full ? (
          <Note
            actions={
              <TextButton
                icon={Plus}
                onClick={() =>
                  change((current) => ({
                    ...current,
                    crew: [...current.crew, ...missing].slice(
                      0,
                      IMO_CREW_LIST_MAX_ROWS,
                    ),
                  }))
                }
              >
                {c.addThem}
              </TextButton>
            }
          >
            {c.onBoard(
              missing.map((member) => member.fullName).join(", "),
              missing.length === 1,
            )}
          </Note>
        ) : null}
        {fillable.length ? (
          <Note
            actions={
              <TextButton
                icon={RefreshCw}
                onClick={() =>
                  change((current) => ({
                    ...current,
                    crew: current.crew.map((member) =>
                      fillImoBlanks(member, onBoard),
                    ),
                  }))
                }
              >
                {c.fillIn}
              </TextButton>
            }
          >
            {c.blanks(
              fillable
                .map((member) => member.fullName || c.crewMember)
                .join(", "),
            )}
          </Note>
        ) : null}
        {scale < 0.7 ? (
          // The cells of the small sheet are hard to hit with a finger.
          <Card title={c.fill}>
            <Rows>
              <Row
                icon={Ship}
                title={c.voyage}
                detail={emptyCells(cellsOf())}
                onClick={() => fillIn(cellsOf())}
              />
              {draft.crew.map((member, index) => (
                <Row
                  key={member.id}
                  initials={
                    member.fullName
                      ? initialsOf(member.fullName)
                      : String(index + 1)
                  }
                  title={member.fullName || `${c.crewMember} ${index + 1}`}
                  detail={emptyCells(cellsOf(member.id))}
                  onClick={() => setOpenRow(member.id)}
                />
              ))}
            </Rows>
          </Card>
        ) : null}
        <div ref={frameRef}>
          <ImoCrewSheet
            formRef={formRef}
            draft={draft}
            language={language}
            scale={scale}
            height={sheetHeight}
            compact={compact}
            openRow={openRow}
            hasNewerDetails={(member) =>
              newerImoDetails(member, onBoard) !== null
            }
            onChange={change}
            onOpenRow={setOpenRow}
            onRowAction={changeRow}
            onOpenCell={(cellId) => {
              if (!returningFocus.current) setOpenCell(cellId);
            }}
          />
          {removed && !full ? (
            <div className={styles.undo}>
              <TextButton icon={Undo2} onClick={undoRemoval}>
                {c.undo}
              </TextButton>
            </div>
          ) : null}
        </div>
      </Stack>
      {cell ? (
        <ImoCrewCellEditor
          key={cell.id}
          field={cell}
          language={language}
          hasPrevious={cellIndex > 0}
          hasNext={cellIndex < cells.length - 1}
          onCommit={saveCell}
          onClose={() => showCell(null)}
        />
      ) : null}
      {compact && row ? (
        <Dialog
          title={row.fullName || `${c.crewMember} ${rowIndex + 1}`}
          size="small"
          onClose={() => setOpenRow(null)}
        >
          <Rows>
            <Row
              icon={PencilLine}
              title={c.details}
              onClick={() => fillIn(cellsOf(row.id))}
            />
            {rowActions(
              {
                index: rowIndex,
                total: draft.crew.length,
                newer: newerImoDetails(row, onBoard) !== null,
              },
              language,
            ).map(({ action, label, icon }) => (
              <Row
                key={action}
                icon={icon}
                tone={action === "remove" ? "danger" : "info"}
                title={label}
                onClick={() => changeRow(action, row.id)}
              />
            ))}
          </Rows>
        </Dialog>
      ) : null}
      {preview ? (
        <ImoCrewListPreviewDialog
          blob={preview}
          language={language}
          returnFocusRef={previewButtonRef}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </Page>
  );
}
