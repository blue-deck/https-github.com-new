import type {
  RecordPhoto,
  RecordWriter,
  YachtPerson,
  YachtPlaceOf,
} from "./yachtRecords";

/** Equipment with its hour meter, what has to be done to it, and what was. */

export const equipmentKinds = [
  "engine",
  "generator",
  "gearbox",
  "electrical",
  "water",
  "climate",
  "navigation",
  "safety",
  "anchoring",
  "tender",
  "rigging",
  "hull",
  "galley",
  "other",
] as const;
export type EquipmentKind = (typeof equipmentKinds)[number];

/** What usually runs by the hour. */
export const kindsWithHours: readonly EquipmentKind[] = [
  "engine",
  "generator",
  "gearbox",
  "tender",
];

export const maximumHours = 999_999;
export const maximumMonthsBetween = 240;
export const maximumHoursBetween = 50_000;

export type Equipment = RecordWriter & {
  id: string;
  kind: EquipmentKind;
  name: string;
  maker: string;
  model: string;
  serialNumber: string;
  place: string;
  details: string;
  /** What the hour meter shows; null for what has none. */
  hours: number | null;
  hoursOn: string | null;
};

/** Something that has to be done again and again. */
export type Service = RecordWriter & {
  id: string;
  equipmentId: string;
  title: string;
  details: string;
  everyMonths: number | null;
  everyHours: number | null;
  lastDoneOn: string | null;
  lastDoneHours: number | null;
  nextDueOn: string | null;
  nextDueHours: number | null;
  personId: string;
  personName: string;
};

/** Something that was done, once. */
export type ServiceRecord = RecordWriter & {
  id: string;
  equipmentId: string;
  serviceId: string;
  title: string;
  doneOn: string;
  hours: number | null;
  /** Somebody from outside, such as a workshop. */
  worker: string;
  details: string;
  photos: RecordPhoto[];
};

export type YachtCare = YachtPlaceOf & {
  people: YachtPerson[];
  places: string[];
  equipment: Equipment[];
  services: Service[];
  /** The latest ones. */
  records: ServiceRecord[];
};

export type EquipmentPageData = YachtPlaceOf & {
  people: YachtPerson[];
  places: string[];
  equipment: Equipment;
  photos: RecordPhoto[];
  services: Service[];
  records: ServiceRecord[];
};

/** A service with what is known about its machine, for lists elsewhere. */
export type StandingService = Pick<
  Service,
  | "id"
  | "title"
  | "equipmentId"
  | "personId"
  | "everyHours"
  | "nextDueOn"
  | "nextDueHours"
> & {
  yachtId: string;
  equipmentName: string;
  equipmentKind: EquipmentKind;
  hours: number | null;
};

export type ServiceState = "late" | "soon" | "later" | "unknown";

const soonDays = 30;

/**
 * How a service stands today. The database counts in the same way when it
 * tells people about it: private.bluedeck_service_state.
 */
export function serviceState(
  {
    nextDueOn,
    nextDueHours,
    everyHours,
  }: Pick<Service, "nextDueOn" | "nextDueHours" | "everyHours">,
  hours: number | null,
  today: string,
): ServiceState {
  const left = hoursLeft({ nextDueHours }, hours);
  if ((nextDueOn && nextDueOn < today) || (left !== null && left <= 0)) {
    return "late";
  }
  if (
    (nextDueOn && nextDueOn <= dayAfter(today, soonDays)) ||
    (left !== null && left <= Math.max(10, (everyHours || 0) * 0.1))
  ) {
    return "soon";
  }
  return nextDueOn || left !== null ? "later" : "unknown";
}

/** How many hours the machine can still run, or null without a meter. */
export function hoursLeft(
  { nextDueHours }: Pick<Service, "nextDueHours">,
  hours: number | null,
) {
  return nextDueHours === null || hours === null
    ? null
    : Math.round((nextDueHours - hours) * 10) / 10;
}

export function dayAfter(day: string, days: number) {
  const time = new Date(`${day}T12:00:00Z`);
  time.setUTCDate(time.getUTCDate() + days);
  return time.toISOString().slice(0, 10);
}

const weights: Record<ServiceState, number> = {
  late: 0,
  soon: 1,
  unknown: 2,
  later: 3,
};

/** What has to be done first stands first. */
export function sortServices<
  T extends Pick<
    Service,
    "title" | "equipmentId" | "everyHours" | "nextDueOn" | "nextDueHours"
  >,
>(
  services: readonly T[],
  hoursOf: (service: T) => number | null,
  today: string,
) {
  const standing = services.map((service) => {
    const hours = hoursOf(service);
    return {
      service,
      state: serviceState(service, hours, today),
      left: hoursLeft(service, hours) ?? Infinity,
    };
  });
  return standing
    .sort(
      (first, second) =>
        weights[first.state] - weights[second.state] ||
        (first.service.nextDueOn || "9999").localeCompare(
          second.service.nextDueOn || "9999",
        ) ||
        first.left - second.left ||
        first.service.title.localeCompare(second.service.title),
    )
    .map(({ service, state }) => ({ service, state }));
}

/** Whether somebody should see to it now. */
export function isServiceDue(service: StandingService, today: string) {
  const state = serviceState(service, service.hours, today);
  return state === "late" || state === "soon";
}
