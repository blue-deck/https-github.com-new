"use client";

import { CalendarCheck, Clock, Cog, History, Plus } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import {
  equipmentIcons,
  ServiceRow,
  serviceTones,
} from "../../../../components/ServiceRow";
import { Button } from "../../../../components/ui/Button";
import {
  Card,
  CardFooter,
  Pill,
  Row,
  Rows,
} from "../../../../components/ui/Card";
import { SearchInput, Segments } from "../../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../components/ui/State";
import { useShowMore } from "../../../../components/ui/useShowMore";
import {
  dueText,
  equipmentKindLabels,
  hoursText,
  intervalText,
  serviceLabel,
} from "../../../../lib/careTexts";
import { localDay } from "../../../../lib/checklists";
import { formatShortDay } from "../../../../lib/dates";
import { refreshMemberData, useMemberData } from "../../../../lib/memberApi";
import { hasWords } from "../../../../lib/searchText";
import {
  sortServices,
  type Equipment,
  type Service,
  type ServiceState,
  type YachtCare,
} from "../../../../lib/yachtCare";
import { placeLabel } from "../../../../lib/yachtPlaces";
import { YachtProblem } from "../YachtProblem";
import { EquipmentDialog } from "./EquipmentDialog";
import { HoursDialog } from "./HoursDialog";
import { ServiceWindow } from "./ServiceWindow";

const copy = {
  en: {
    title: "Maintenance",
    yacht: "Yacht",
    add: "Add equipment",
    hours: "Enter hours",
    filter: "Show",
    due: "Up next",
    equipment: "Equipment",
    history: "Done",
    search: "Search",
    nothing: "Nothing matches your search.",
    emptyTitle: "Never miss a service",
    emptyText:
      "Add your engine, generator or life raft. BlueDeck suggests what is usually serviced and tells you when it is time.",
    planEmpty: "No service planned yet",
    planEmptyText:
      "Open a piece of equipment and add what has to be done to it regularly.",
    historyEmpty: "Nothing written down yet",
    historyEmptyText: "What was serviced stays here with its photos and notes.",
  },
  tr: {
    title: "Bakım",
    yacht: "Yat",
    add: "Ekipman ekle",
    hours: "Saatleri gir",
    filter: "Göster",
    due: "Sıradaki",
    equipment: "Ekipman",
    history: "Yapılan",
    search: "Ara",
    nothing: "Aramanıza uyan kayıt yok.",
    emptyTitle: "Hiçbir bakımı kaçırmayın",
    emptyText:
      "Makinenizi, jeneratörünüzü ya da can salınızı ekleyin. BlueDeck hangi bakımların yapıldığını önerir, zamanı gelince haber verir.",
    planEmpty: "Henüz planlanan bakım yok",
    planEmptyText: "Bir ekipmanı açıp düzenli yapılması gerekenleri ekleyin.",
    historyEmpty: "Henüz bir kayıt yok",
    historyEmptyText:
      "Yapılan bakımlar fotoğrafları ve notlarıyla burada kalır.",
  },
} as const;

const views = ["due", "equipment", "history"] as const;

const searchFrom = 8;

/** What has to be serviced on a yacht, its equipment, and what was done. */
export function MaintenancePage() {
  const yachtId = String(useParams()?.id || "");
  const requested = useSearchParams().get("show");
  const view = views.find((item) => item === requested) || "due";
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<YachtCare>(
    `/api/yachts/${yachtId}/maintenance`,
    { refreshSeconds: 120 },
  );
  const [window, setWindow] = useState<"add" | "hours" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const base = `/yachts/${yachtId}/maintenance`;
  const renew = () => refreshMemberData(`/api/yachts/${yachtId}`);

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

  const machines = new Map(data.equipment.map((item) => [item.id, item]));
  const services = sortServices(
    data.services,
    ({ equipmentId }) => machines.get(equipmentId)?.hours ?? null,
    localDay(),
  );
  const metered = data.equipment.filter(({ hours }) => hours !== null);
  const opened = data.services.find(({ id }) => id === openId);
  const openedMachine = opened && machines.get(opened.equipmentId);
  const addButton = (
    <Button tone="primary" icon={Plus} onClick={() => setWindow("add")}>
      {c.add}
    </Button>
  );

  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        back={{ href: `/yachts/${yachtId}`, label: data.yacht.name || c.yacht }}
        actions={
          data.equipment.length ? (
            <>
              {metered.length ? (
                <Button icon={Clock} onClick={() => setWindow("hours")}>
                  {c.hours}
                </Button>
              ) : null}
              {addButton}
            </>
          ) : null
        }
      />
      {data.equipment.length ? (
        <Stack>
          <Segments
            label={c.filter}
            value={view}
            options={views.map((value) => ({
              value,
              label: c[value],
              count:
                value === "equipment"
                  ? data.equipment.length
                  : value === "due"
                    ? services.filter(({ state }) => state !== "later").length
                    : undefined,
            }))}
            onChange={(value) =>
              globalThis.history.replaceState(
                null,
                "",
                value === "due" ? base : `${base}?show=${value}`,
              )
            }
          />
          {view === "due" ? (
            <Upcoming
              services={services}
              machines={machines}
              onOpen={setOpenId}
            />
          ) : view === "equipment" ? (
            <EquipmentList
              equipment={data.equipment}
              services={services}
              base={base}
            />
          ) : (
            <DoneList data={data} machines={machines} base={base} />
          )}
        </Stack>
      ) : (
        <EmptyState icon={Cog} title={c.emptyTitle} action={addButton}>
          {c.emptyText}
        </EmptyState>
      )}
      {window === "add" ? (
        <EquipmentDialog
          help={{ ...data, yachtId }}
          onClose={() => setWindow(null)}
          onSaved={(id) => {
            renew();
            router.push(`${base}/${id}`);
          }}
        />
      ) : null}
      {window === "hours" ? (
        <HoursDialog
          yachtId={yachtId}
          equipment={metered}
          onClose={() => setWindow(null)}
          onSaved={renew}
        />
      ) : null}
      {opened && openedMachine ? (
        <ServiceWindow
          help={{ ...data, yachtId }}
          service={opened}
          machine={openedMachine}
          machineHref={`${base}/${openedMachine.id}`}
          onClose={() => setOpenId(null)}
          onChanged={renew}
        />
      ) : null}
    </Page>
  );
}

type Standing = { service: Service; state: ServiceState };
type Machines = ReadonlyMap<string, Equipment>;

function Upcoming({
  services,
  machines,
  onOpen,
}: {
  services: readonly Standing[];
  machines: Machines;
  onOpen: (id: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [query, setQuery] = useState("");
  const found = services.filter(({ service }) =>
    hasWords(
      [
        serviceLabel(service.title, language),
        machines.get(service.equipmentId)?.name,
        service.personName,
      ].join(" "),
      query,
    ),
  );
  const { shown, more } = useShowMore(found);
  if (!services.length) {
    return (
      <EmptyState icon={CalendarCheck} title={c.planEmpty}>
        {c.planEmptyText}
      </EmptyState>
    );
  }
  return (
    <>
      {services.length > searchFrom || query ? (
        <SearchInput label={c.search} value={query} onChange={setQuery} />
      ) : null}
      {found.length ? (
        <Card>
          <Rows>
            {shown.map(({ service }) => {
              const machine = machines.get(service.equipmentId);
              return machine ? (
                <ServiceRow
                  key={service.id}
                  service={service}
                  hours={machine.hours}
                  kind={machine.kind}
                  detail={[
                    machine.name,
                    intervalText(service, language),
                    service.personName,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  onClick={() => onOpen(service.id)}
                />
              ) : null;
            })}
          </Rows>
          {more ? <CardFooter>{more}</CardFooter> : null}
        </Card>
      ) : (
        <p>{c.nothing}</p>
      )}
    </>
  );
}

function EquipmentList({
  equipment,
  services,
  base,
}: {
  equipment: readonly Equipment[];
  services: readonly Standing[];
  base: string;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [query, setQuery] = useState("");
  const found = equipment.filter((item) =>
    hasWords(
      [
        item.name,
        item.maker,
        item.model,
        item.serialNumber,
        placeLabel(item.place, language),
        equipmentKindLabels[item.kind][language],
      ].join(" "),
      query,
    ),
  );
  const { shown, more } = useShowMore(found);
  return (
    <>
      {equipment.length > searchFrom || query ? (
        <SearchInput label={c.search} value={query} onChange={setQuery} />
      ) : null}
      {found.length ? (
        <Card>
          <Rows>
            {shown.map((item) => {
              // Its most urgent service comes first in the sorted list.
              const next = services.find(
                ({ service }) => service.equipmentId === item.id,
              );
              return (
                <Row
                  key={item.id}
                  href={`${base}/${item.id}`}
                  icon={equipmentIcons[item.kind]}
                  title={item.name}
                  detail={[
                    [item.maker, item.model].filter(Boolean).join(" ") ||
                      equipmentKindLabels[item.kind][language],
                    item.hours === null ? "" : hoursText(item.hours, language),
                    placeLabel(item.place, language),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  trailing={
                    next && next.state !== "later" ? (
                      <Pill tone={serviceTones[next.state]}>
                        {dueText(
                          next.service,
                          item.hours,
                          next.state,
                          language,
                          localDay(),
                        )}
                      </Pill>
                    ) : null
                  }
                />
              );
            })}
          </Rows>
          {more ? <CardFooter>{more}</CardFooter> : null}
        </Card>
      ) : (
        <p>{c.nothing}</p>
      )}
    </>
  );
}

function DoneList({
  data,
  machines,
  base,
}: {
  data: YachtCare;
  machines: Machines;
  base: string;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { shown, more } = useShowMore(data.records);
  if (!data.records.length) {
    return (
      <EmptyState icon={History} title={c.historyEmpty}>
        {c.historyEmptyText}
      </EmptyState>
    );
  }
  return (
    <Card>
      <Rows>
        {shown.map((record) => {
          const machine = machines.get(record.equipmentId);
          return (
            <Row
              key={record.id}
              href={`${base}/${record.equipmentId}`}
              icon={equipmentIcons[machine?.kind || "other"]}
              photo={record.photos[0]?.link}
              tone="success"
              title={serviceLabel(record.title, language)}
              detail={[
                machine?.name,
                record.hours === null ? "" : hoursText(record.hours, language),
                record.worker || record.createdBy,
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={<Pill>{formatShortDay(record.doneOn, language)}</Pill>}
            />
          );
        })}
      </Rows>
      {more ? <CardFooter>{more}</CardFooter> : null}
    </Card>
  );
}
