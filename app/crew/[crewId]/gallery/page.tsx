import type { Metadata } from "next";
import { CrewPortalClient } from "./CrewPortalClient";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ crewId: string }>;
};

// Also the CV QR code destination. The first HTML carries no crew data;
// CrewPortalClient asks /api/crew/ID/cv, which applies canViewCrewCv.
export const metadata: Metadata = {
  title: "Crew Portal | BlueDeck",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CrewPortalPage({ params }: PageProps) {
  const { crewId } = await params;
  return <CrewPortalClient crewId={crewId} />;
}
