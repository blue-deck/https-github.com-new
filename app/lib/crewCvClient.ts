// Browser side of the Crew Portal / CV access rule. The server decides
// (canViewCrewCv); this module only turns its answer into a destination.

export type CrewCvView = "access" | "cv" | "gallery";

export type CrewCvResult<T> =
  | { kind: "ready"; data: T }
  | { kind: "allowed" }
  | { kind: "signup" }
  | { kind: "pricing" }
  | { kind: "not_found" }
  | { kind: "error" };

export const crewCvPricingPath = "/pricing";

export function crewCvSignupPath(crewId: string) {
  const next = `/find-crew/${encodeURIComponent(crewId)}`;
  return `/login?mode=signup&next=${encodeURIComponent(next)}`;
}

export function crewPortalPath(crewId: string) {
  return `/crew/${encodeURIComponent(crewId)}/gallery`;
}

export function crewCvApiPath(crewId: string, view: CrewCvView) {
  return `/api/crew/${encodeURIComponent(crewId)}/cv?view=${view}`;
}

export function interpretCrewCvResponse<T>(
  status: number,
  body: unknown,
): CrewCvResult<T> {
  const payload =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  if (status === 200 && payload.ok === true && payload.access === "allowed") {
    return "data" in payload
      ? { kind: "ready", data: payload.data as T }
      : { kind: "allowed" };
  }
  if (status === 401) return { kind: "signup" };
  if (status === 403 && payload.access === "pricing") return { kind: "pricing" };
  if (status === 404) return { kind: "not_found" };
  return { kind: "error" };
}

export function crewCvRedirectPath(
  result: CrewCvResult<unknown>,
  crewId: string,
) {
  if (result.kind === "signup") return crewCvSignupPath(crewId);
  if (result.kind === "pricing") return crewCvPricingPath;
  return "";
}

// Every CV/portal photo is requested with the viewer's session. The avatar is
// only public while the member is listed in Find Crew.
export function isPrivateCrewCvMediaUrl(source: string) {
  return /^\/api\/find-crew\/[^/?#]+\/media\?kind=(avatar|(experience|portfolio)&id=[0-9a-f-]{36})$/i.test(
    source,
  );
}
