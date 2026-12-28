import { memberPage, onFirstVisit } from "../../../lib/pageMetadata";
import { CrewCvClient } from "./CrewCvClient";

type PageProps = {
  params: Promise<{ crewId: string }>;
};

// The first HTML carries no crew data: the session lives in the browser, so
// CrewCvClient asks /api/crew/ID/cv, which applies canViewCrewCv.
export const generateMetadata = memberPage({
  en: "Crew CV",
  tr: "Mürettebat CV’si",
});

export const generateStaticParams = onFirstVisit;

export default async function CrewCvPage({ params }: PageProps) {
  const { crewId } = await params;
  return <CrewCvClient crewId={crewId} />;
}
