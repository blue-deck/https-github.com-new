import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import { loadRecordPhotos } from "../../../../../lib/recordPhotosServer";
import { readYacht } from "../../../../../lib/yachtAccessServer";
import type { EquipmentPageData } from "../../../../../lib/yachtCare";
import { loadYachtCare } from "../../../../../lib/yachtCareServer";
import {
  loadYachtPeople,
  placeOfMember,
} from "../../../../../lib/yachtPeopleServer";
import { loadYachtPlaces } from "../../../../../lib/yachtPlacesServer";

type RouteContext = { params: Promise<{ id: string; equipmentId: string }> };

/** One machine with its plans, everything that was done, and its photos. */
export async function GET(request: Request, context: RouteContext) {
  const { id, equipmentId } = await context.params;
  return readYacht(request, id, async (member) => {
    if (!isCanonicalUuid(equipmentId)) return null;
    const { service, yacht } = member;
    const [people, places, care, photos] = await Promise.all([
      loadYachtPeople(service, yacht),
      loadYachtPlaces(service, yacht.id),
      loadYachtCare(member, equipmentId),
      loadRecordPhotos(member, "equipment", [equipmentId]),
    ]);
    const [equipment] = care.equipment;
    if (!equipment) return null;
    return {
      ...placeOfMember(member),
      people,
      places,
      equipment,
      photos: photos.get(equipmentId) || [],
      services: care.services,
      records: care.records,
    } satisfies EquipmentPageData;
  });
}
