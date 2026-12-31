import { localDay } from "../../../../lib/checklists";
import { readYacht } from "../../../../lib/yachtAccessServer";
import { isServiceDue } from "../../../../lib/yachtCare";
import {
  loadServicesDone,
  loadStandingServices,
} from "../../../../lib/yachtCareServer";
import { loadExpenses } from "../../../../lib/yachtExpensesServer";
import { askedMonth, loadLogMonth } from "../../../../lib/yachtLogServer";
import {
  loadYachtPeople,
  placeOfMember,
} from "../../../../lib/yachtPeopleServer";
import type { YachtReport } from "../../../../lib/yachtReport";
import { loadOpenWork, loadWorkOfMonth } from "../../../../lib/yachtWorkServer";

type RouteContext = { params: Promise<{ id: string }> };

/** Everything about one month for the owner: ?month=2027-01. */
export async function GET(request: Request, context: RouteContext) {
  return readYacht(
    request,
    (await context.params).id,
    async (member) => {
      const { service, yacht } = member;
      const month = askedMonth(request);
      const [people, log, servicesDone, services, workDone, workOpen, spent] =
        await Promise.all([
          loadYachtPeople(service, yacht),
          loadLogMonth(member, month),
          loadServicesDone(member, month),
          loadStandingServices(service, { yachtId: yacht.id }),
          loadWorkOfMonth(service, yacht.id, month),
          loadOpenWork(service, yacht.id),
          loadExpenses(member, month),
        ]);
      const today = localDay();
      return {
        ...placeOfMember(member),
        month,
        crew: people.map(({ name, position }) => ({ name, position })),
        log,
        servicesDone,
        servicesDue: services.filter((entry) => isServiceDue(entry, today)),
        workDone,
        workOpen,
        expenses: spent.expenses,
      } satisfies YachtReport;
    },
    "captain",
  );
}
