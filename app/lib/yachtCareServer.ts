import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  amount,
  day,
  link,
  needed,
  oneOf,
  person,
  words,
  type RecordFields,
} from "./recordFields";
import { loadRecordPhotos } from "./recordPhotosServer";
import type { YachtMember } from "./yachtAccessServer";
import {
  equipmentKinds,
  maximumHours,
  maximumHoursBetween,
  maximumMonthsBetween,
  type Equipment,
  type EquipmentKind,
  type Service,
  type ServiceRecord,
  type StandingService,
} from "./yachtCare";
import { nextMonth } from "./yachtLogServer";
import {
  loadNames,
  number,
  text,
  writerOf,
  type Names,
} from "./yachtPeopleServer";

type Row = Record<string, unknown>;

const hours = amount(maximumHours, 1);

export const equipmentFields: RecordFields = {
  kind: needed(oneOf(equipmentKinds)),
  name: needed(words(120)),
  maker: words(80),
  model: words(80),
  serialNumber: words(80),
  place: words(80),
  details: words(2000),
  hours,
  hoursOn: day,
};

export const serviceFields: RecordFields = {
  equipmentId: needed(link),
  title: needed(words(160)),
  details: words(4000),
  everyMonths: amount(maximumMonthsBetween),
  everyHours: amount(maximumHoursBetween),
  lastDoneOn: day,
  lastDoneHours: hours,
  personId: person,
};

export const serviceRecordFields: RecordFields = {
  equipmentId: needed(link),
  serviceId: link,
  title: needed(words(160)),
  doneOn: needed(day),
  hours,
  worker: words(120),
  details: words(4000),
};

const recordPage = 60;

/** What was serviced in one month, with the machine it was done to. */
export async function loadServicesDone(
  { service, yacht }: YachtMember,
  month: string,
) {
  const { data, error } = await service
    .from("yacht_service_records")
    .select("title,done_on,hours,worker,details,yacht_equipment(name)")
    .eq("yacht_id", yacht.id)
    .gte("done_on", `${month}-01`)
    .lt("done_on", nextMonth(month))
    .order("done_on", { ascending: true })
    .limit(1000);
  if (error) throw error;
  return ((data || []) as unknown as Row[]).map((row) => ({
    title: text(row.title),
    equipment: text((row.yacht_equipment as Row | null)?.name),
    doneOn: text(row.done_on),
    hours: number(row.hours),
    worker: text(row.worker),
    details: text(row.details),
  }));
}

/** The equipment of a yacht, or one machine of it, with all that belongs. */
export async function loadYachtCare(member: YachtMember, equipmentId?: string) {
  const { service, yacht } = member;
  const equipmentQuery = service
    .from("yacht_equipment")
    .select("*")
    .eq("yacht_id", yacht.id);
  const servicesQuery = service
    .from("yacht_services")
    .select("*")
    .eq("yacht_id", yacht.id);
  const recordsQuery = service
    .from("yacht_service_records")
    .select("*")
    .eq("yacht_id", yacht.id);
  const [equipment, services, records] = await Promise.all([
    (equipmentId ? equipmentQuery.eq("id", equipmentId) : equipmentQuery)
      .order("name")
      .limit(400),
    (equipmentId
      ? servicesQuery.eq("equipment_id", equipmentId)
      : servicesQuery
    )
      .order("title")
      .limit(1000),
    (equipmentId ? recordsQuery.eq("equipment_id", equipmentId) : recordsQuery)
      .order("done_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(equipmentId ? 500 : recordPage),
  ]);
  for (const { error } of [equipment, services, records]) {
    if (error) throw error;
  }
  const equipmentRows = (equipment.data || []) as Row[];
  const serviceRows = (services.data || []) as Row[];
  const recordRows = (records.data || []) as Row[];
  const [names, photos] = await Promise.all([
    loadNames(
      service,
      [...equipmentRows, ...serviceRows, ...recordRows].flatMap((row) => [
        row.created_by,
        row.changed_by,
      ]),
      serviceRows.map((row) => row.assigned_to),
    ),
    loadRecordPhotos(
      member,
      "service-record",
      recordRows.map((row) => text(row.id)),
    ),
  ]);
  return {
    equipment: equipmentRows.map((row) => toEquipment(row, names, member)),
    services: serviceRows.map((row) => toService(row, names, member)),
    records: recordRows.map((row): ServiceRecord => ({
      id: text(row.id),
      equipmentId: text(row.equipment_id),
      serviceId: text(row.service_id),
      title: text(row.title),
      doneOn: text(row.done_on),
      hours: number(row.hours),
      worker: text(row.worker),
      details: text(row.details),
      photos: photos.get(text(row.id)) || [],
      ...writerOf(row, names, member, false),
    })),
  };
}

/** Services with their machines: of one yacht, or given to one person. */
export async function loadStandingServices(
  service: SupabaseClient,
  whose: { yachtId: string } | { profileId: string },
): Promise<StandingService[]> {
  const query = service
    .from("yacht_services")
    .select(
      "id,yacht_id,title,equipment_id,assigned_to,every_hours,next_due_on,next_due_hours,yacht_equipment(name,kind,hours)",
    );
  const { data, error } = await (
    "yachtId" in whose
      ? query.eq("yacht_id", whose.yachtId)
      : query.eq("assigned_to", whose.profileId)
  ).limit(1000);
  if (error) throw error;
  return ((data || []) as unknown as Row[]).map((row) => {
    const machine = (row.yacht_equipment || {}) as Row;
    return {
      id: text(row.id),
      yachtId: text(row.yacht_id),
      title: text(row.title),
      equipmentId: text(row.equipment_id),
      equipmentName: text(machine.name),
      equipmentKind: machine.kind as EquipmentKind,
      personId: text(row.assigned_to),
      hours: number(machine.hours),
      everyHours: number(row.every_hours),
      nextDueOn: text(row.next_due_on) || null,
      nextDueHours: number(row.next_due_hours),
    };
  });
}

function toEquipment(row: Row, names: Names, member: YachtMember): Equipment {
  return {
    id: text(row.id),
    kind: row.kind as EquipmentKind,
    name: text(row.name),
    maker: text(row.maker),
    model: text(row.model),
    serialNumber: text(row.serial_number),
    place: text(row.place),
    details: text(row.details),
    hours: number(row.hours),
    hoursOn: text(row.hours_on) || null,
    ...writerOf(row, names, member, true),
  };
}

function toService(row: Row, names: Names, member: YachtMember): Service {
  return {
    id: text(row.id),
    equipmentId: text(row.equipment_id),
    title: text(row.title),
    details: text(row.details),
    everyMonths: number(row.every_months),
    everyHours: number(row.every_hours),
    lastDoneOn: text(row.last_done_on) || null,
    lastDoneHours: number(row.last_done_hours),
    nextDueOn: text(row.next_due_on) || null,
    nextDueHours: number(row.next_due_hours),
    personId: text(row.assigned_to),
    personName: names.profiles.get(text(row.assigned_to)) || "",
    ...writerOf(row, names, member, true),
  };
}
