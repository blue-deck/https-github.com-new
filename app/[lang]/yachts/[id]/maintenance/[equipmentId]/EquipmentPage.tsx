"use client";

import { CalendarPlus, Clock, Cog, FileDown, Pencil, Plus } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { RecordPhotos } from "../../../../../components/RecordPhotos";
import { RecordWindow } from "../../../../../components/RecordWindow";
import { ServiceRow } from "../../../../../components/ServiceRow";
import {
  ButtonLink,
  IconButton,
  TextButton,
} from "../../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  Facts,
  Pill,
  Row,
  Rows,
  WrittenText,
} from "../../../../../components/ui/Card";
import {
  ActionRow,
  Page,
  PageHeader,
  Stack,
} from "../../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../../components/ui/State";
import { useShowMore } from "../../../../../components/ui/useShowMore";
import {
  equipmentKindLabels,
  hoursText,
  intervalText,
  serviceLabel,
} from "../../../../../lib/careTexts";
import { localDay } from "../../../../../lib/checklists";
import { formatDay, formatShortDay } from "../../../../../lib/dates";
import { notify } from "../../../../../lib/feedback";
import { refreshMemberData, useMemberData } from "../../../../../lib/memberApi";
import { offerReload } from "../../../../../lib/missingPart";
import {
  sortServices,
  type EquipmentPageData,
  type ServiceRecord,
} from "../../../../../lib/yachtCare";
import { placeLabel } from "../../../../../lib/yachtPlaces";
import { YachtProblem } from "../../YachtProblem";
import { EquipmentDialog } from "../EquipmentDialog";
import { HoursDialog } from "../HoursDialog";
import { ServiceDialog } from "../ServiceDialog";
import { ServiceDoneDialog } from "../ServiceDoneDialog";
import { ServiceWindow } from "../ServiceWindow";

const copy = {
  en: {
    list: "Maintenance",
    edit: "Edit",
    hours: "Running hours",
    enter: "Enter hours",
    since: (day: string) => `Written down on ${day}`,
    plans: "Service plan",
    plan: "Plan a service",
    noPlans: "Nothing is planned for it yet.",
    done: "What was done",
    write: "Write something down",
    noRecords: "Nothing was written down yet.",
    about: "About",
    kind: "Type",
    maker: "Maker",
    model: "Model",
    serial: "Serial number",
    place: "Place",
    day: "Date",
    worker: "Done by",
    pdf: "Save the history as a PDF",
    preparing: "Preparing…",
    pdfFailed: "The PDF could not be created. Please try again.",
    goneTitle: "This equipment no longer exists",
    goneText: "It has been deleted in the meantime.",
  },
  tr: {
    list: "Bakım",
    edit: "Düzenle",
    hours: "Çalışma saati",
    enter: "Saati gir",
    since: (day: string) => `${day} tarihinde yazıldı`,
    plans: "Bakım planı",
    plan: "Bakım planla",
    noPlans: "Bunun için henüz bir bakım planlanmadı.",
    done: "Yapılanlar",
    write: "Yapılanı yaz",
    noRecords: "Henüz bir şey yazılmadı.",
    about: "Bilgiler",
    kind: "Tür",
    maker: "Marka",
    model: "Model",
    serial: "Seri numarası",
    place: "Yer",
    day: "Tarih",
    worker: "Yapan",
    pdf: "Geçmişi PDF olarak kaydet",
    preparing: "Hazırlanıyor…",
    pdfFailed: "PDF oluşturulamadı. Lütfen yeniden deneyin.",
    goneTitle: "Bu ekipman artık yok",
    goneText: "Bu arada silinmiş.",
  },
} as const;

type OpenWindow =
  | "edit"
  | "hours"
  | "plan"
  | "write"
  | { service: string }
  | { record: string; editing?: boolean };

/** One machine: its hours, what has to be done to it, and what was. */
export function EquipmentPage() {
  const params = useParams();
  const yachtId = String(params?.id || "");
  const equipmentId = String(params?.equipmentId || "");
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<EquipmentPageData>(
    `/api/yachts/${yachtId}/maintenance/${equipmentId}`,
    { refreshSeconds: 120 },
  );
  const [window, setWindow] = useState<OpenWindow | null>(null);
  const list = `/yachts/${yachtId}/maintenance`;

  if (!data || error?.code === "record_not_found") {
    return (
      <Page width="narrow" busy={!error}>
        {!error ? (
          <>
            <PageHeader title={c.list} back={{ href: list, label: c.list }} />
            <Loading />
          </>
        ) : error.code === "record_not_found" ? (
          <EmptyState
            icon={Cog}
            level={1}
            title={c.goneTitle}
            action={
              <ButtonLink tone="primary" href={list}>
                {c.list}
              </ButtonLink>
            }
          >
            {c.goneText}
          </EmptyState>
        ) : (
          <YachtProblem error={error} onRetry={() => void reload()} />
        )}
      </Page>
    );
  }

  const { equipment } = data;
  const help = { ...data, yachtId };
  const close = () => setWindow(null);
  const renew = () => refreshMemberData(`/api/yachts/${yachtId}`);
  const services = sortServices(
    data.services,
    () => equipment.hours,
    localDay(),
  );
  const openService =
    typeof window === "object" && window && "service" in window
      ? data.services.find(({ id }) => id === window.service)
      : undefined;
  const openRecord =
    typeof window === "object" && window && "record" in window
      ? data.records.find(({ id }) => id === window.record)
      : undefined;

  return (
    <Page width="narrow">
      <PageHeader
        title={equipment.name}
        description={
          [equipment.maker, equipment.model].filter(Boolean).join(" ") ||
          equipmentKindLabels[equipment.kind][language]
        }
        back={{ href: list, label: c.list }}
        actions={
          <IconButton
            icon={Pencil}
            label={c.edit}
            outlined
            onClick={() => setWindow("edit")}
          />
        }
      />
      <Stack>
        {equipment.hours === null ? null : (
          <Card>
            <Rows>
              <Row
                icon={Clock}
                title={hoursText(equipment.hours, language)}
                detail={
                  equipment.hoursOn
                    ? c.since(formatShortDay(equipment.hoursOn, language))
                    : c.hours
                }
                trailing={<Pill tone="info">{c.enter}</Pill>}
                onClick={() => setWindow("hours")}
              />
            </Rows>
          </Card>
        )}

        <Card title={c.plans}>
          {services.length ? (
            <Rows>
              {services.map(({ service }) => (
                <ServiceRow
                  key={service.id}
                  service={service}
                  hours={equipment.hours}
                  kind={equipment.kind}
                  detail={[intervalText(service, language), service.personName]
                    .filter(Boolean)
                    .join(" · ")}
                  onClick={() => setWindow({ service: service.id })}
                />
              ))}
            </Rows>
          ) : (
            <CardHint>{c.noPlans}</CardHint>
          )}
          <CardFooter>
            <TextButton icon={CalendarPlus} onClick={() => setWindow("plan")}>
              {c.plan}
            </TextButton>
          </CardFooter>
        </Card>

        <History
          data={data}
          onOpen={(record) => setWindow({ record })}
          onWrite={() => setWindow("write")}
        />

        <RecordPhotos
          yachtId={yachtId}
          owner={{ kind: "equipment", id: equipmentId }}
          photos={data.photos}
          onChanged={renew}
        />

        <Card title={c.about}>
          <CardBody>
            <Facts
              items={[
                {
                  label: c.kind,
                  value: equipmentKindLabels[equipment.kind][language],
                },
                { label: c.maker, value: equipment.maker },
                { label: c.model, value: equipment.model },
                { label: c.serial, value: equipment.serialNumber },
                {
                  label: c.place,
                  value: placeLabel(equipment.place, language),
                },
              ]}
            />
            {equipment.details ? (
              <WrittenText>{equipment.details}</WrittenText>
            ) : null}
          </CardBody>
        </Card>
      </Stack>

      {window === "edit" ? (
        <EquipmentDialog
          help={help}
          equipment={equipment}
          onClose={close}
          onSaved={renew}
          onDeleted={() => {
            router.replace(list);
            renew();
          }}
        />
      ) : null}
      {window === "hours" ? (
        <HoursDialog
          yachtId={yachtId}
          equipment={[equipment]}
          onClose={close}
          onSaved={renew}
        />
      ) : null}
      {window === "plan" ? (
        <ServiceDialog
          help={help}
          machine={equipment}
          onClose={close}
          onSaved={renew}
        />
      ) : null}
      {window === "write" ? (
        <ServiceDoneDialog
          yachtId={yachtId}
          machine={equipment}
          onClose={close}
          onSaved={renew}
        />
      ) : null}
      {openService ? (
        <ServiceWindow
          help={help}
          service={openService}
          machine={equipment}
          onClose={close}
          onChanged={renew}
        />
      ) : null}
      {openRecord && typeof window === "object" && window ? (
        "editing" in window && window.editing ? (
          <ServiceDoneDialog
            yachtId={yachtId}
            machine={equipment}
            record={openRecord}
            onClose={close}
            onSaved={renew}
          />
        ) : (
          <RecordWindow
            title={serviceLabel(openRecord.title, language)}
            description={equipment.name}
            facts={[
              { label: c.day, value: formatDay(openRecord.doneOn, language) },
              {
                label: c.hours,
                value:
                  openRecord.hours === null
                    ? ""
                    : hoursText(openRecord.hours, language),
              },
              { label: c.worker, value: openRecord.worker },
            ]}
            text={openRecord.details}
            writer={openRecord}
            onEdit={() => setWindow({ record: openRecord.id, editing: true })}
            onClose={close}
          >
            <RecordPhotos
              yachtId={yachtId}
              owner={{ kind: "service-record", id: openRecord.id }}
              photos={openRecord.photos}
              inWindow
              onChanged={renew}
            />
          </RecordWindow>
        )
      ) : null}
    </Page>
  );
}

function History({
  data,
  onOpen,
  onWrite,
}: {
  data: EquipmentPageData;
  onOpen: (id: string) => void;
  onWrite: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { shown, more } = useShowMore<ServiceRecord>(data.records);
  const [preparing, setPreparing] = useState(false);

  async function save() {
    setPreparing(true);
    try {
      const { downloadCarePdf } = await import("../../../../../lib/carePdf");
      await downloadCarePdf(data, language);
    } catch (error) {
      if (!offerReload(error)) notify.error(c.pdfFailed);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <Card title={c.done}>
      {data.records.length ? (
        <Rows>
          {shown.map((record) => (
            <Row
              key={record.id}
              photo={record.photos[0]?.link}
              icon={Cog}
              tone="success"
              title={serviceLabel(record.title, language)}
              detail={[
                record.hours === null ? "" : hoursText(record.hours, language),
                record.worker || record.createdBy,
                record.details,
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={<Pill>{formatShortDay(record.doneOn, language)}</Pill>}
              onClick={() => onOpen(record.id)}
            />
          ))}
        </Rows>
      ) : (
        <CardHint>{c.noRecords}</CardHint>
      )}
      <CardFooter>
        {more}
        <ActionRow>
          <TextButton icon={Plus} onClick={onWrite}>
            {c.write}
          </TextButton>
          {data.records.length ? (
            <TextButton
              icon={FileDown}
              disabled={preparing}
              onClick={() => void save()}
            >
              {preparing ? c.preparing : c.pdf}
            </TextButton>
          ) : null}
        </ActionRow>
      </CardFooter>
    </Card>
  );
}
