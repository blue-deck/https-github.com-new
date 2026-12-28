import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicFooter } from "../../../components/PublicSiteChrome";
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
  const { crewId } = await params;
  const profile = await getDiscoverableCrew(crewId);

  if (!profile) notFound();

  return (
    <div className="bd-site-shell min-h-screen text-[#071f3c]">
      <main id="main-content">
        <PublicCrewProfile profile={profile} />
      </main>

      <PublicFooter />
    </div>
  );
}
