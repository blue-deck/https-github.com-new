const millisecondsPerDay = 24 * 60 * 60 * 1000;

export type ExpiryAlertLevel =
  | "normal"
  | "warning"
  | "critical"
  | "expired";

export type SavedExpiryAlert = {
  id: string;
  title?: string | null;
  source_type?: string | null;
  source_id?: string | null;
  status?: string | null;
  expiry_date?: string | null;
};

export type ExpiringDocument = {
  id: string;
  title?: string | null;
  file_name?: string | null;
  expiry_date?: string | null;
};

export type ActiveExpiryAlert = {
  id: string;
  title: string;
  sourceType: string | null;
  sourceId: string | null;
  expiryDate: string;
  level: ExpiryAlertLevel;
};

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

export function calculateExpiryAlertLevel(
  dateString: string | null | undefined,
  now = new Date(),
): ExpiryAlertLevel {
  const days = daysUntilExpiry(dateString, now);

  if (days === null) return "normal";
  if (days < 0) return "expired";
  if (days <= 14) return "critical";
  if (days <= 30) return "warning";

  return "normal";
}

export function isInsideThreeMonthAlertWindow(
  dateString: string | null | undefined,
  now = new Date(),
) {
  const expiry = parseIsoDate(dateString);
  if (!expiry) return false;

  return (
    expiry.getTime() <= addUtcCalendarMonths(todayAsUtcDate(now), 3).getTime()
  );
}

/**
 * Everything on a yacht that expires within three months and has not been
 * marked resolved, soonest first. Every page that shows or counts expiry
 * alerts uses this list, so they always agree.
 */
export function activeExpiryAlerts(
  documents: readonly ExpiringDocument[],
  savedAlerts: readonly SavedExpiryAlert[],
  now = new Date(),
): ActiveExpiryAlert[] {
  const savedByDocument = new Map(
    savedAlerts
      .filter((alert) => alert.source_type === "document" && alert.source_id)
      .map((alert) => [alert.source_id as string, alert]),
  );

  const candidates = [
    ...documents
      .filter((document) => {
        const saved = savedByDocument.get(document.id);
        // Resolving covers one expiry date. A renewed date is a new alert.
        return !(
          saved?.status === "resolved" &&
          saved.expiry_date === document.expiry_date
        );
      })
      .map((document) => ({
        id: `document:${document.id}`,
        title: document.title || document.file_name || "Untitled document",
        sourceType: "document",
        sourceId: document.id,
        expiryDate: document.expiry_date || "",
      })),
    ...savedAlerts
      .filter(
        (alert) =>
          alert.source_type !== "document" && alert.status !== "resolved",
      )
      .map((alert) => ({
        id: alert.id,
        title: alert.title || "Untitled record",
        sourceType: alert.source_type || null,
        sourceId: alert.source_id || null,
        expiryDate: alert.expiry_date || "",
      })),
  ];

  return candidates
    .filter((alert) => isInsideThreeMonthAlertWindow(alert.expiryDate, now))
    .map((alert) => ({
      ...alert,
      level: calculateExpiryAlertLevel(alert.expiryDate, now),
    }))
    .sort((first, second) => first.expiryDate.localeCompare(second.expiryDate));
}

/** Expired, or expiring within 14 days. */
export function isUrgentExpiry(alert: Pick<ActiveExpiryAlert, "level">) {
  return alert.level === "expired" || alert.level === "critical";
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
