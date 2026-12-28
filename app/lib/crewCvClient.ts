// The way to a CV in the browser. Who may open one is decided on the server
// alone; see canViewCrewCv.

export function crewCvPath(crewId: string) {
  return `/crew/${encodeURIComponent(crewId)}`;
}

export function crewCvApiPath(crewId: string, view: "access" | "cv") {
  return `/api/crew/${encodeURIComponent(crewId)}/cv?view=${view}`;
}

/** For a member who may not open it. */
export const crewCvPricingPath = "/pricing";

/** A visitor opens an account and comes back to the profile. */
export function crewCvSignupPath(crewId: string) {
  const next = `/find-crew/${encodeURIComponent(crewId)}`;
  return `/signup?next=${encodeURIComponent(next)}`;
}

const openedFrom = "bluedeck.cv-opened-from";

/** Remembers for the way back where a CV is being opened. */
export function noteCvOpenedHere(crewId: string) {
  const { pathname: page } = window.location;
  try {
    sessionStorage.setItem(openedFrom, JSON.stringify({ crewId, page }));
  } catch {
    // Without this storage the way back leads to Find Crew.
  }
}

/** The page where this CV was opened in this tab; empty when there is none. */
export function cvOpenedFrom(crewId: string): string {
  try {
    const noted = JSON.parse(sessionStorage.getItem(openedFrom) || "{}");
    return noted.crewId === crewId ? String(noted.page) : "";
  } catch {
    return "";
  }
}
