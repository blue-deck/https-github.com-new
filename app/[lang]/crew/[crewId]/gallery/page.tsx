import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { CrewPortalClient } from "./CrewPortalClient";

type PageProps = {
  params: Promise<{ crewId: string }>;
};

// Also the CV QR code destination. The first HTML carries no crew data;
// CrewPortalClient asks /api/crew/ID/cv, which applies canViewCrewCv.
export const generateMetadata = memberPage({
  en: "Crew photos and CV",
  tr: "Mürettebat fotoğrafları ve CV’si",
});

export const generateStaticParams = onFirstVisit;

export default async function CrewPortalPage({ params }: PageProps) {
  const { crewId } = await params;
  return <CrewPortalClient crewId={crewId} />;
}
