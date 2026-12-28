import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDiscoverableCrew } from "../../../lib/findCrewData";
import {
  languageOf,
  publicMetadata,
  type PageParams,
} from "../../../lib/pageMetadata";
import { positionLabel } from "../../../lib/yachtLabels";
import { PublicCrewProfile } from "./PublicCrewProfile";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  page: PageParams<{ crewId: string }>,
): Promise<Metadata> {
  const { crewId } = await page.params;
  const profile = await getDiscoverableCrew(crewId);
  if (!profile) return {};

  const language = await languageOf(page);
  const position = positionLabel(profile.currentPosition, language);
  return {
    ...publicMetadata(
      `/find-crew/${encodeURIComponent(profile.crewId)}`,
      language,
      {
        title: `${profile.displayName}, ${position} | BlueDeck`,
        description:
          language === "tr"
            ? `BlueDeck’te bir mürettebat profili: ${position}.`
            : `A crew profile on BlueDeck: ${position}.`,
      },
    ),
    robots: { index: false, follow: false },
  };
}

export default async function FindCrewProfilePage({
  params,
}: PageParams<{ crewId: string }>) {
  const profile = await getDiscoverableCrew((await params).crewId);
  if (!profile) notFound();
  return <PublicCrewProfile key={profile.crewId} profile={profile} />;
}
