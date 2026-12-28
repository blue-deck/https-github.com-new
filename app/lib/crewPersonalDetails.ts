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
