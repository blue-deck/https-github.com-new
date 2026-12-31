import { readYacht } from "../../../../lib/yachtAccessServer";
import type { YachtCare } from "../../../../lib/yachtCare";
import { loadYachtCare } from "../../../../lib/yachtCareServer";
import {
  loadYachtPeople,
  placeOfMember,
} from "../../../../lib/yachtPeopleServer";
import { loadYachtPlaces } from "../../../../lib/yachtPlacesServer";

type RouteContext = { params: Promise<{ id: string }> };

/** The equipment of a yacht, what has to be done to it, and what was done. */
export async function GET(request: Request, context: RouteContext) {
  return readYacht(request, (await context.params).id, async (member) => {
    const { service, yacht } = member;
    const [people, places, care] = await Promise.all([
      loadYachtPeople(service, yacht),
      loadYachtPlaces(service, yacht.id),
      loadYachtCare(member),
    ]);
    return {
      ...placeOfMember(member),
      people,
      places,
      ...care,
    } satisfies YachtCare;
  });
}
