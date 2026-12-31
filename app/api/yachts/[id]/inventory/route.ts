import { readYacht } from "../../../../lib/yachtAccessServer";
import { placeOfMember } from "../../../../lib/yachtPeopleServer";
import { loadYachtPlaces } from "../../../../lib/yachtPlacesServer";
import type { YachtStock } from "../../../../lib/yachtStock";
import { loadStock } from "../../../../lib/yachtStockServer";

type RouteContext = { params: Promise<{ id: string }> };

/** Everything in stock on a yacht. */
export async function GET(request: Request, context: RouteContext) {
  return readYacht(request, (await context.params).id, async (member) => {
    const { service, yacht } = member;
    const [items, places, equipment] = await Promise.all([
      loadStock(member),
      loadYachtPlaces(service, yacht.id),
      service
        .from("yacht_equipment")
        .select("id,name")
        .eq("yacht_id", yacht.id)
        .order("name")
        .limit(400),
    ]);
    if (equipment.error) throw equipment.error;
    return {
      ...placeOfMember(member),
      items,
      places,
      equipment: equipment.data || [],
    } satisfies YachtStock;
  });
}
