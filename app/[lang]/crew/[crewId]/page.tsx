import { memberPage, onFirstVisit } from "../../../lib/pageMetadata";
import { CrewCvPage } from "./CrewCvPage";

export const generateMetadata = memberPage({
  en: "Crew CV",
  tr: "Mürettebat CV’si",
});

export const generateStaticParams = onFirstVisit;

/**
 * The CV of a crew member. The page itself says nothing about them: what it
 * shows comes later, and only for somebody who may see it (canViewCrewCv).
 */
export default async function CrewCv({
  params,
}: {
  params: Promise<{ crewId: string }>;
}) {
  const { crewId } = await params;
  return <CrewCvPage key={crewId} crewId={crewId} />;
}
