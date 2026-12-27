export type YachtDepartmentId =
  | "Command"
  | "Deck"
  | "Engineering"
  | "Interior"
  | "Galley"
  | "Purser"
  | "Guest"
  | "Toys"
  | "Safety"
  | "Security"
  | "Medical";

export type YachtPosition = {
  title: string;
  department: YachtDepartmentId;
  rank: number;
  level: "Command" | "Department Head" | "Supervisor" | "Crew" | "Junior";
};

export type ChecklistTaskCategory = {
  id: string;
  label: string;
  department: YachtDepartmentId;
  type: string;
  hint: string;
};

export const yachtDepartments: YachtDepartmentId[] = [
  "Command",
  "Deck",
  "Engineering",
  "Interior",
  "Galley",
  "Purser",
  "Guest",
  "Toys",
  "Safety",
  "Security",
  "Medical",
];

export const checklistTaskCategories: ChecklistTaskCategory[] = [
  {
    id: "deck",
    label: "Deck",
    department: "Deck",
    type: "Deck Operations",
    hint: "Washdowns, mooring, tender, exterior, anchoring and deck rounds.",
  },
  {
    id: "interior",
    label: "Interior",
    department: "Interior",
    type: "Interior Service",
    hint: "Housekeeping, cabins, laundry, service and guest areas.",
  },
  {
    id: "maintenance",
    label: "Maintenance",
    department: "Engineering",
    type: "Maintenance",
    hint: "PMS, defects, deck gear, hotel systems and planned maintenance.",
  },
  {
    id: "engineering",
    label: "Engineering",
    department: "Engineering",
    type: "Engineering",
    hint: "Engine room rounds, generators, HVAC, watermaker and machinery checks.",
  },
  {
    id: "safety",
    label: "Safety",
    department: "Safety",
    type: "Safety / SMS",
    hint: "LSA, FFE, drills, permits, security and pollution prevention.",
  },
  {
    id: "galley",
    label: "Galley",
    department: "Galley",
    type: "Galley",
    hint: "Provisioning, hygiene, fridges, meal prep and galley close-down.",
  },
  {
    id: "guest",
    label: "Guest",
    department: "Guest",
    type: "Guest Operations",
    hint: "Guest arrival, preferences, transfers, toys and owner-ready routines.",
  },
];

export const yachtCrewPositions: YachtPosition[] = [
  { title: "Master", department: "Command", rank: 101, level: "Command" },
  { title: "Captain", department: "Command", rank: 100, level: "Command" },
  { title: "Fleet Captain", department: "Command", rank: 98, level: "Command" },
  { title: "Relief Captain", department: "Command", rank: 96, level: "Command" },
  { title: "Staff Captain", department: "Command", rank: 94, level: "Command" },
  { title: "Build Captain", department: "Command", rank: 92, level: "Command" },
  { title: "Chase Boat Captain", department: "Command", rank: 91, level: "Command" },
  { title: "Chief Officer", department: "Deck", rank: 90, level: "Department Head" },
  { title: "Chief Mate", department: "Deck", rank: 89, level: "Department Head" },
  { title: "First Officer", department: "Deck", rank: 88, level: "Department Head" },
  { title: "First Mate", department: "Deck", rank: 86, level: "Department Head" },
  { title: "Second Officer", department: "Deck", rank: 82, level: "Supervisor" },
  { title: "2nd Officer", department: "Deck", rank: 82, level: "Supervisor" },
  { title: "Third Officer", department: "Deck", rank: 76, level: "Supervisor" },
  { title: "3rd Officer", department: "Deck", rank: 76, level: "Supervisor" },
  { title: "Junior Officer", department: "Deck", rank: 72, level: "Supervisor" },
  { title: "Officer of the Watch", department: "Deck", rank: 74, level: "Supervisor" },
  { title: "Safety Officer", department: "Safety", rank: 74, level: "Supervisor" },
  { title: "Bosun", department: "Deck", rank: 70, level: "Supervisor" },
  { title: "Boatswain", department: "Deck", rank: 70, level: "Supervisor" },
  { title: "Lead Deckhand", department: "Deck", rank: 62, level: "Supervisor" },
  { title: "Senior Deckhand", department: "Deck", rank: 58, level: "Crew" },
  { title: "Tender Driver", department: "Deck", rank: 56, level: "Crew" },
  { title: "Able Seafarer", department: "Deck", rank: 54, level: "Crew" },
  { title: "Carpenter", department: "Deck", rank: 54, level: "Crew" },
  { title: "Paint / Finish Specialist", department: "Deck", rank: 52, level: "Crew" },
  { title: "Deckhand", department: "Deck", rank: 50, level: "Crew" },
  { title: "Junior Deckhand", department: "Deck", rank: 42, level: "Junior" },
  { title: "Dayworker Deckhand", department: "Deck", rank: 36, level: "Junior" },
  { title: "Deck/Stew", department: "Deck", rank: 45, level: "Crew" },

  { title: "Chief Engineer", department: "Engineering", rank: 90, level: "Department Head" },
  { title: "Sole Engineer", department: "Engineering", rank: 78, level: "Department Head" },
  { title: "Second Engineer", department: "Engineering", rank: 76, level: "Supervisor" },
  { title: "2nd Engineer", department: "Engineering", rank: 76, level: "Supervisor" },
  { title: "Third Engineer", department: "Engineering", rank: 68, level: "Supervisor" },
  { title: "3rd Engineer", department: "Engineering", rank: 68, level: "Supervisor" },
  { title: "Engineer", department: "Engineering", rank: 64, level: "Crew" },
  { title: "ETO", department: "Engineering", rank: 72, level: "Supervisor" },
  { title: "AV/IT Officer", department: "Engineering", rank: 66, level: "Crew" },
  { title: "Deck Engineer", department: "Engineering", rank: 62, level: "Crew" },
  { title: "Electrician", department: "Engineering", rank: 60, level: "Crew" },
  { title: "Junior Engineer", department: "Engineering", rank: 50, level: "Junior" },
  { title: "Motorman", department: "Engineering", rank: 44, level: "Junior" },
  { title: "Oiler", department: "Engineering", rank: 42, level: "Junior" },

  { title: "Interior Manager", department: "Interior", rank: 86, level: "Department Head" },
  { title: "Chief Steward/ess", department: "Interior", rank: 82, level: "Department Head" },
  { title: "Chief Stewardess", department: "Interior", rank: 82, level: "Department Head" },
  { title: "Chief Steward", department: "Interior", rank: 82, level: "Department Head" },
  { title: "Sole Steward/ess", department: "Interior", rank: 74, level: "Department Head" },
  { title: "Head of Service", department: "Interior", rank: 72, level: "Supervisor" },
  { title: "Head Housekeeper", department: "Interior", rank: 70, level: "Supervisor" },
  { title: "Second Steward/ess", department: "Interior", rank: 66, level: "Supervisor" },
  { title: "2nd Stewardess", department: "Interior", rank: 66, level: "Supervisor" },
  { title: "Second Stewardess", department: "Interior", rank: 66, level: "Supervisor" },
  { title: "Third Steward/ess", department: "Interior", rank: 60, level: "Crew" },
  { title: "3rd Stewardess", department: "Interior", rank: 60, level: "Crew" },
  { title: "Service Steward/ess", department: "Interior", rank: 56, level: "Crew" },
  { title: "Service Stewardess", department: "Interior", rank: 56, level: "Crew" },
  { title: "Housekeeping Steward/ess", department: "Interior", rank: 54, level: "Crew" },
  { title: "Housekeeping Stewardess", department: "Interior", rank: 54, level: "Crew" },
  { title: "Laundry Steward/ess", department: "Interior", rank: 50, level: "Crew" },
  { title: "Laundry Stewardess", department: "Interior", rank: 50, level: "Crew" },
  { title: "Stewardess", department: "Interior", rank: 50, level: "Crew" },
  { title: "Steward", department: "Interior", rank: 50, level: "Crew" },
  { title: "Junior Steward/ess", department: "Interior", rank: 42, level: "Junior" },
  { title: "Junior Stewardess", department: "Interior", rank: 42, level: "Junior" },
  { title: "Butler", department: "Interior", rank: 58, level: "Crew" },
  { title: "Senior Butler", department: "Interior", rank: 64, level: "Supervisor" },
  { title: "Spa Therapist", department: "Interior", rank: 48, level: "Crew" },
  { title: "Masseuse", department: "Interior", rank: 48, level: "Crew" },
  { title: "Nanny", department: "Interior", rank: 48, level: "Crew" },

  { title: "Executive Chef", department: "Galley", rank: 82, level: "Department Head" },
  { title: "Head Chef", department: "Galley", rank: 78, level: "Department Head" },
  { title: "Chef", department: "Galley", rank: 74, level: "Department Head" },
  { title: "Sole Chef", department: "Galley", rank: 72, level: "Department Head" },
  { title: "Sous Chef", department: "Galley", rank: 64, level: "Supervisor" },
  { title: "Pastry Chef", department: "Galley", rank: 60, level: "Crew" },
  { title: "Crew Chef", department: "Galley", rank: 58, level: "Crew" },
  { title: "Cook/Stew", department: "Galley", rank: 48, level: "Crew" },
  { title: "Galley Hand", department: "Galley", rank: 40, level: "Junior" },

  { title: "Chief Purser", department: "Purser", rank: 88, level: "Department Head" },
  { title: "Purser", department: "Purser", rank: 84, level: "Department Head" },
  { title: "Yacht Administrator", department: "Purser", rank: 68, level: "Supervisor" },
  { title: "Crew Coordinator", department: "Purser", rank: 60, level: "Crew" },

  { title: "Guest Relations Manager", department: "Guest", rank: 72, level: "Supervisor" },
  { title: "Watersports Manager", department: "Toys", rank: 66, level: "Supervisor" },
  { title: "Dive Master", department: "Toys", rank: 58, level: "Crew" },
  { title: "Dive Instructor", department: "Toys", rank: 56, level: "Crew" },
  { title: "Watersports Instructor", department: "Toys", rank: 54, level: "Crew" },
  { title: "Beach Club Attendant", department: "Toys", rank: 44, level: "Junior" },
  { title: "Helicopter Landing Officer", department: "Safety", rank: 68, level: "Supervisor" },
  { title: "Security Officer", department: "Security", rank: 58, level: "Crew" },
  { title: "Medic", department: "Medical", rank: 58, level: "Crew" },
  { title: "Nurse", department: "Medical", rank: 58, level: "Crew" },
  { title: "Owner", department: "Guest", rank: 98, level: "Command" },
  { title: "Yacht Manager", department: "Command", rank: 92, level: "Command" },
];

export const positionSelectGroups = yachtDepartments
  .map((department) => ({
    department,
    positions: yachtCrewPositions
      .filter((position) => position.department === department)
      .map((position) => position.title),
  }))
  .filter((group) => group.positions.length > 0);

export const yachtPositionTitles = yachtCrewPositions.map((position) => position.title);

// Other spellings of a job that is already in the list. Saved values keep
// working, but nobody has to choose between two names for the same job.
const positionSpellings: Record<string, string> = {
  Master: "Captain",
  "Chief Mate": "Chief Officer",
  "First Mate": "First Officer",
  "2nd Officer": "Second Officer",
  "3rd Officer": "Third Officer",
  Boatswain: "Bosun",
  "2nd Engineer": "Second Engineer",
  "3rd Engineer": "Third Engineer",
  "Chief Stewardess": "Chief Steward/ess",
  "Chief Steward": "Chief Steward/ess",
  "2nd Stewardess": "Second Steward/ess",
  "Second Stewardess": "Second Steward/ess",
  "3rd Stewardess": "Third Steward/ess",
  "Service Stewardess": "Service Steward/ess",
  "Housekeeping Stewardess": "Housekeeping Steward/ess",
  "Laundry Stewardess": "Laundry Steward/ess",
  "Junior Stewardess": "Junior Steward/ess",
};

/** The one name under which a job is listed. */
export function canonicalPosition(title: string) {
  return positionSpellings[title] || title;
}

/** Every job once, by department, for lists people choose from. */
export const positionOptionGroups = positionSelectGroups.map((group) => ({
  ...group,
  positions: group.positions.filter((title) => !(title in positionSpellings)),
}));

/** The same jobs in one list. */
export const positionTitles = positionOptionGroups.flatMap(
  (group) => group.positions,
);

export function getPosition(title?: string | null) {
  const normalized = normalizePosition(title);
  return yachtCrewPositions.find((position) => normalizePosition(position.title) === normalized);
}

export function getDefaultPositionForAccountType(role?: string) {
  const normalizedRole = (role || "").trim().toLowerCase();
  if (normalizedRole === "captain") return "Captain";
  if (normalizedRole === "owner") return "Owner";
  if (normalizedRole === "management") return "Yacht Manager";
  return "";
}

function normalizePosition(value?: string | null) {
  return (value || "").trim().toLowerCase();
}
