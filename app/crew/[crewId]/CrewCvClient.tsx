"use client";

import type { CrewCvDocumentData } from "../../lib/crewCvFormat";
import { text } from "../../lib/crewCvFormat";
import { CrewCvStatus, useCrewCv, usePrivateCrewMedia } from "../useCrewCvAccess";
import { CrewCvDocument } from "./CrewCvDocument";

export function CrewCvClient({ crewId }: { crewId: string }) {
  const state = useCrewCv<CrewCvDocumentData>(crewId, "cv");
  const ready = state.kind === "ready" ? state : null;
  const mediaSource = usePrivateCrewMedia(
    ready ? ready.data.experiences.map((experience) => text(experience, "photo_url")) : [],
    ready ? ready.authorization : "",
  );

  if (!ready) return <CrewCvStatus state={state} />;
  return <CrewCvDocument cv={ready.data} mediaSource={mediaSource} />;
}
