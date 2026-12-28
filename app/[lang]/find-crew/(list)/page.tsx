import { redirect } from "next/navigation";
import { addressParams } from "../../../lib/addressParams";
import {
  crewSearchParams,
  withoutPersonalCrewFilters,
} from "../../../lib/crewSearch";
import { parseCrewSearchRequest } from "../../../lib/crewSearchRequest";
import { listDiscoverableCrewPage } from "../../../lib/findCrewData";
import { publicPage } from "../../../lib/pageMetadata";
import { noteFailure } from "../../../lib/siteErrorsServer";
import { CrewSearch } from "../CrewSearch";
import { crewSearchPath } from "../crewSearchTerms";

export const dynamic = "force-dynamic";

export const generateMetadata = publicPage("/find-crew", {
  en: {
    title: "Find yacht crew | BlueDeck",
    description:
      "Yacht crew who are looking for work, by position, availability and experience.",
  },
  tr: {
    title: "Yat mürettebatı bul | BlueDeck",
    description:
      "İş arayan yat mürettebatı: pozisyona, müsaitliğe ve deneyime göre.",
  },
});

export default async function FindCrewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = parseCrewSearchRequest(addressParams(await searchParams));
  if (!parsed.ok) redirect("/find-crew");
  if (parsed.cursor) redirect(crewSearchPath(parsed.filters));

  // The page is prepared before anyone knows who is asking. Personal filters
  // follow in the browser once it has the session of an account that hires.
  const filters = withoutPersonalCrewFilters(parsed.filters);
  const result = await listDiscoverableCrewPage("", filters).catch(
    (error: unknown) => {
      // The browser asks once more and says so when that fails as well.
      noteFailure("find-crew", "first_page_not_loaded", error);
      return null;
    },
  );
  return (
    <CrewSearch
      first={
        result && {
          search: crewSearchParams(filters).toString(),
          page: {
            entries: result.profiles,
            total: result.total,
            cursor: result.nextCursor,
          },
        }
      }
    />
  );
}
