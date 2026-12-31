/** Checklist records as the server hands them to the captain and the crew. */

export type ChecklistTaskRecord = {
  id: string;
  text: string;
  completed: boolean;
  completedAt: string | null;
  completedByName: string | null;
  /** The captain's reference photo, as a temporary link. */
  beforePhoto: string;
  /** The crew member's proof, as a temporary link. */
  afterPhoto: string;
  /** What is stored for these photos; needed to replace one of them. */
  beforePhotoPath: string;
  afterPhotoPath: string;
};

export type ChecklistRecord = {
  id: string;
  /** The same for every copy of a repeating checklist. */
  seriesId: string;
  yachtId: string;
  yachtName: string;
  title: string;
  department: string;
  type: string;
  assigneeId: string;
  assigneeName: string;
  senderName: string;
  completed: boolean;
  createdAt: string;
  completedAt: string | null;
  /** A calendar day, YYYY-MM-DD. */
  dueDate: string | null;
  frequency: ChecklistFrequency;
  /** True while BlueDeck hands out a new copy every day, week or month. */
  repeating: boolean;
  /** True for the automatic copies of a repeating checklist. */
  repeatedCopy: boolean;
  captainNote: string;
  returnedNote: string;
  returnedAt: string | null;
  tasks: ChecklistTaskRecord[];
};

/** What a list shows of a checklist that is finished. */
export type FinishedChecklist = Pick<
  ChecklistRecord,
  | "id"
  | "yachtId"
  | "yachtName"
  | "title"
  | "assigneeName"
  | "createdAt"
  | "completedAt"
>;

/** What the checklist page of a yacht shows: to the crew only their own. */
export type YachtChecklists = {
  yacht: { id: string; name: string };
  isCaptain: boolean;
  open: ChecklistRecord[];
  /** The newest copy of every checklist that keeps repeating. */
  repeating: ChecklistRecord[];
  /** How many are finished; they are loaded when somebody looks at them. */
  finished: number;
};

export const checklistFrequencyValues = [
  "one-time",
  "daily",
  "weekly",
  "monthly",
] as const;

export type ChecklistFrequency = (typeof checklistFrequencyValues)[number];

export type ChecklistDueState = "none" | "later" | "soon" | "today" | "late";

export const maximumChecklistTitleLength = 120;
export const maximumChecklistTasks = 200;
export const maximumChecklistTaskLength = 500;
export const maximumChecklistNoteLength = 2000;
export const maximumReturnNoteLength = 500;
export const checklistStorageMonths = 6;
/** With its tasks and photo links a checklist is large: few travel at once. */
export const completeChecklistsPerRequest = 10;

const proofChangeWindowMilliseconds = 24 * 60 * 60 * 1000;
const dayMilliseconds = 24 * 60 * 60 * 1000;

export function checklistFrequency(value: unknown): ChecklistFrequency {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  return (checklistFrequencyValues as readonly string[]).includes(text)
    ? (text as ChecklistFrequency)
    : "one-time";
}

/** The calendar day in the member's own time zone. */
export function localDay(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
  );
}

export function checklistDueState(
  checklist: Pick<ChecklistRecord, "completed" | "dueDate">,
  today = localDay(),
): ChecklistDueState {
  if (checklist.completed || !isCalendarDay(checklist.dueDate)) return "none";
  const days =
    (Date.parse(`${checklist.dueDate}T00:00:00Z`) -
      Date.parse(`${today}T00:00:00Z`)) /
    dayMilliseconds;
  if (days < 0) return "late";
  if (days === 0) return "today";
  return days <= 2 ? "soon" : "later";
}

export function checklistProgress(checklist: Pick<ChecklistRecord, "tasks">) {
  const total = checklist.tasks.length;
  const done = checklist.tasks.filter((task) => task.completed).length;
  return {
    total,
    done,
    percent: total ? Math.round((done / total) * 100) : 0,
  };
}

/** The day the first checklist of a series is due: the end of its period. */
export function firstDueDay(
  frequency: Exclude<ChecklistFrequency, "one-time">,
  now = new Date(),
) {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  // Weeks run from Monday to Sunday.
  if (frequency === "weekly") {
    day.setDate(day.getDate() + ((7 - day.getDay()) % 7));
  }
  if (frequency === "monthly") day.setMonth(day.getMonth() + 1, 0);
  return localDay(day);
}

/** Proof photos can still be corrected for one day after completion. */
export function canChangeProof(
  checklist: Pick<ChecklistRecord, "completed" | "completedAt">,
  now = Date.now(),
) {
  if (!checklist.completed) return true;
  const completedAt = Date.parse(checklist.completedAt || "");
  return (
    Number.isFinite(completedAt) &&
    now - completedAt < proofChangeWindowMilliseconds
  );
}

const dueOrder: Record<ChecklistDueState, number> = {
  late: 0,
  today: 1,
  soon: 2,
  later: 3,
  none: 4,
};

/** What needs attention first comes first; finished work is newest first. */
export function sortChecklists<
  T extends Pick<
    ChecklistRecord,
    "completed" | "completedAt" | "createdAt" | "dueDate"
  >,
>(checklists: readonly T[], today = localDay()) {
  return [...checklists].sort((first, second) => {
    if (first.completed !== second.completed) return first.completed ? 1 : -1;
    if (first.completed) {
      return time(second.completedAt) - time(first.completedAt);
    }
    const order =
      dueOrder[checklistDueState(first, today)] -
      dueOrder[checklistDueState(second, today)];
    if (order) return order;
    if (first.dueDate !== second.dueDate) {
      return (first.dueDate || "9999").localeCompare(second.dueDate || "9999");
    }
    return time(second.createdAt) - time(first.createdAt);
  });
}

function time(value: string | null) {
  const parsed = Date.parse(value || "");
  return Number.isFinite(parsed) ? parsed : 0;
}
