import type { StandingService } from "./yachtCare";
import type { Expense } from "./yachtExpenses";
import type { LogEntry } from "./yachtLog";
import type { YachtPlaceOf } from "./yachtRecords";
import type { WorkOrder } from "./yachtWork";

/** Everything the owner of a yacht wants to know about one month. */
export type YachtReport = YachtPlaceOf & {
  month: string;
  crew: Array<{ name: string; position: string }>;
  log: LogEntry[];
  servicesDone: Array<{
    title: string;
    equipment: string;
    doneOn: string;
    hours: number | null;
    worker: string;
    details: string;
  }>;
  /** Maintenance that has come close or is late today. */
  servicesDue: StandingService[];
  workDone: WorkOrder[];
  /** What is still open today. */
  workOpen: WorkOrder[];
  expenses: Expense[];
};
