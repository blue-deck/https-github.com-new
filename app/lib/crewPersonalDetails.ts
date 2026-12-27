/**
 * Body and lifestyle details of a crew member. They never travel with the
 * public directory: only accounts that can hire receive them, through
 * /api/find-crew/[crewId]/details.
 */
export type CrewPersonalDetails = {
  gender: string;
  maritalStatus: string;
  heightCm: number | null;
  weightKg: number | null;
  smoker: string;
  visibleTattoos: string;
};

export function isCrewPersonalDetails(
  value: unknown,
): value is CrewPersonalDetails {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const details = value as Record<string, unknown>;
  return (
    ["gender", "maritalStatus", "smoker", "visibleTattoos"].every(
      (field) =>
        typeof details[field] === "string" &&
        (details[field] as string).length <= 120,
    ) &&
    ["heightCm", "weightKg"].every(
      (field) =>
        details[field] === null ||
        (typeof details[field] === "number" && Number.isFinite(details[field])),
    )
  );
}
