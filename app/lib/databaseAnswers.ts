/**
 * True when the database itself said no, so nothing was changed. A broken
 * connection carries no such code: the change may well have been made.
 */
export function databaseRefused(answer: {
  status: number;
  error: { code?: string } | null;
}) {
  return (
    answer.status > 0 && /^(?!08)[0-9A-Z]{5}$/.test(answer.error?.code || "")
  );
}
