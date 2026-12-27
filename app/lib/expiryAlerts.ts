const millisecondsPerDay = 24 * 60 * 60 * 1000;

/** Papers are worth a reminder in the three months before they run out. */
export type ExpiryState = "none" | "soon" | "expired";

export function expiryState(
  date: string | null | undefined,
  now = new Date(),
): ExpiryState {
  const days = daysUntilExpiry(date, now);
  if (days === null) return "none";
  if (days < 0) return "expired";
  return isInsideThreeMonthAlertWindow(date, now) ? "soon" : "none";
}

/** The state of a person's papers is the state of the worst one. */
export function worstExpiryState(
  papers: ReadonlyArray<{ expiryDate: string | null }>,
  now = new Date(),
): ExpiryState {
  const states = papers.map((paper) => expiryState(paper.expiryDate, now));
  if (states.includes("expired")) return "expired";
  return states.includes("soon") ? "soon" : "none";
}

export function daysUntilExpiry(
  dateString: string | null | undefined,
  now = new Date(),
) {
  const expiry = parseIsoDate(dateString);
  if (!expiry) return null;

  return Math.ceil(
    (expiry.getTime() - todayAsUtcDate(now).getTime()) / millisecondsPerDay,
  );
}

function isInsideThreeMonthAlertWindow(
  dateString: string | null | undefined,
  now = new Date(),
) {
  const expiry = parseIsoDate(dateString);
  if (!expiry) return false;

  return (
    expiry.getTime() <= addUtcCalendarMonths(todayAsUtcDate(now), 3).getTime()
  );
}

/** What runs out first comes first; the rest keeps its order. */
export function sortByExpiry<T extends { expiryDate: string | null }>(
  papers: readonly T[],
  now = new Date(),
) {
  const urgent = papers
    .filter((paper) => expiryState(paper.expiryDate, now) !== "none")
    .sort((first, second) =>
      (first.expiryDate || "").localeCompare(second.expiryDate || ""),
    );
  return [
    ...urgent,
    ...papers.filter((paper) => expiryState(paper.expiryDate, now) === "none"),
  ];
}

function parseIsoDate(value: string | null | undefined) {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

function todayAsUtcDate(now: Date) {
  return new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );
}

function addUtcCalendarMonths(date: Date, months: number) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const targetMonthStart = new Date(Date.UTC(year, month + months, 1));
  const targetMonthEnd = new Date(
    Date.UTC(
      targetMonthStart.getUTCFullYear(),
      targetMonthStart.getUTCMonth() + 1,
      0,
    ),
  );

  return new Date(
    Date.UTC(
      targetMonthStart.getUTCFullYear(),
      targetMonthStart.getUTCMonth(),
      Math.min(day, targetMonthEnd.getUTCDate()),
    ),
  );
}
