import { readYacht } from "../../../../lib/yachtAccessServer";
import type { YachtLog } from "../../../../lib/yachtLog";
import {
  askedMonth,
  loadLogMonth,
  loadLogSurroundings,
} from "../../../../lib/yachtLogServer";
import {
  loadYachtPeople,
  placeOfMember,
} from "../../../../lib/yachtPeopleServer";

type RouteContext = { params: Promise<{ id: string }> };

/** One month of the logbook: ?month=2027-01 */
export async function GET(request: Request, context: RouteContext) {
  return readYacht(request, (await context.params).id, async (member) => {
    const month = askedMonth(request);
    const [people, entries, surroundings] = await Promise.all([
      loadYachtPeople(member.service, member.yacht),
      loadLogMonth(member, month),
      loadLogSurroundings(member),
    ]);
    return {
      ...placeOfMember(member),
      people,
      month,
      entries,
      ...surroundings,
    } satisfies YachtLog;
  });
}
