import { readYacht } from "../../../../lib/yachtAccessServer";
import type { YachtExpenses } from "../../../../lib/yachtExpenses";
import { loadExpenses } from "../../../../lib/yachtExpensesServer";
import { askedMonth } from "../../../../lib/yachtLogServer";
import { placeOfMember } from "../../../../lib/yachtPeopleServer";

type RouteContext = { params: Promise<{ id: string }> };

/** What was spent in one month: ?month=2027-01. The crew sees its own. */
export async function GET(request: Request, context: RouteContext) {
  return readYacht(request, (await context.params).id, async (member) => {
    const month = askedMonth(request);
    return {
      ...placeOfMember(member),
      month,
      ...(await loadExpenses(member, month)),
    } satisfies YachtExpenses;
  });
}
