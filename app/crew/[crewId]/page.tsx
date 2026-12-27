import type { Metadata } from "next";
import { CrewCvClient } from "./CrewCvClient";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ crewId: string }>;
};

// The first HTML carries no crew data: the session lives in the browser, so
// CrewCvClient asks /api/crew/ID/cv, which applies canViewCrewCv.
export const metadata: Metadata = {
  title: "Crew CV | BlueDeck",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CrewCvPage({ params }: PageProps) {
  const { crewId } = await params;
  return <CrewCvClient crewId={crewId} />;
}
