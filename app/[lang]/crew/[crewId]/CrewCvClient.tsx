"use client";

import type { CrewCvDocumentData } from "../../../lib/crewCvFormat";
import { CrewCvStatus, useCrewCv } from "../useCrewCvAccess";
import { CrewCvDocument } from "./CrewCvDocument";

export function CrewCvClient({ crewId }: { crewId: string }) {
  const state = useCrewCv<CrewCvDocumentData>(crewId, "cv");
  if (state.kind !== "ready") return <CrewCvStatus state={state} />;
  return <CrewCvDocument cv={state.data} />;
}
