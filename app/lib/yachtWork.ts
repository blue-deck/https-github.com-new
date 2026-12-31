import { isCalendarDay, localDay } from "./checklists";

/** Defects and work on a yacht, as everybody on board shares them. */

export const workKinds = ["defect", "work"] as const;
export type WorkKind = (typeof workKinds)[number];

export const workPriorities = ["normal", "high", "urgent"] as const;
export type WorkPriority = (typeof workPriorities)[number];

export const workStatuses = ["open", "doing", "waiting", "done"] as const;
export type WorkStatus = (typeof workStatuses)[number];

export const maximumWorkTitle = 160;
export const maximumWorkDetails = 4000;
export const maximumWorkPlace = 80;
export const maximumWorkNote = 2000;
export const maximumWorkPhotos = 12;
/** So many can be added to a new entry right away. */
export const newWorkPhotos = 4;

/** What a list shows of one entry. */
export type WorkOrder = {
  id: string;
  /** What people on board call it: 1, 2, 3 and so on for each yacht. */
  number: number;
  kind: WorkKind;
  title: string;
  department: string;
  place: string;
  priority: WorkPriority;
  status: WorkStatus;
  /** A calendar day, YYYY-MM-DD. */
  dueDate: string | null;
  /** The crew profile of whoever does it; empty while nobody does. */
  personId: string;
  personName: string;
  createdAt: string;
  doneAt: string | null;
  /** The first photo, as a temporary link. */
  photo: string;
};

/** Somebody work can be given to. */
export type YachtPerson = {
  profileId: string;
  name: string;
  position: string;
};

export type YachtWorkList = {
  yacht: { id: string; name: string };
  /** The own crew profile and department. */
  me: { profileId: string; department: string };
  isCaptain: boolean;
  people: YachtPerson[];
  /** Places that were named before, the usual ones first. */
  places: string[];
  open: WorkOrder[];
  /** How many are finished; they are loaded when somebody looks at them. */
  finished: number;
};

export type WorkPhoto = {
  id: string;
  link: string;
  stage: "before" | "after";
  mayDelete: boolean;
};

/** One step in the history of an entry. */
export type WorkNote = {
  id: string;
  kind: "note" | "status" | "priority" | "person" | "due";
  text: string;
  /** What it is since then: a status, a priority, a day, or a name. */
  to: string;
  by: string;
  at: string;
};

export type WorkOrderDetail = WorkOrder & {
  details: string;
  outcome: string;
  createdBy: string;
  doneBy: string;
  photos: WorkPhoto[];
  notes: WorkNote[];
  /** Whoever wrote it, and the captain. */
  mayEdit: boolean;
};

export type WorkOrderPage = {
  yacht: { id: string; name: string };
  me: { profileId: string };
  isCaptain: boolean;
  people: YachtPerson[];
  places: string[];
  work: WorkOrderDetail;
};

/** Finished work and work without a day is never late. */
export function isWorkLate(
  { status, dueDate }: Pick<WorkOrder, "status" | "dueDate">,
  today = localDay(),
) {
  return status !== "done" && isCalendarDay(dueDate) && dueDate < today;
}

/** What needs attention first comes first. */
export function sortWork<T extends WorkOrder>(
  orders: readonly T[],
  today = localDay(),
) {
  const weight = (order: T) =>
    (order.priority === "urgent" ? 0 : 4) +
    (isWorkLate(order, today) ? 0 : 2) +
    (order.priority === "high" ? 0 : 1);
  return [...orders].sort(
    (first, second) =>
      weight(first) - weight(second) ||
      (first.dueDate || "9999").localeCompare(second.dueDate || "9999") ||
      second.number - first.number,
  );
}
