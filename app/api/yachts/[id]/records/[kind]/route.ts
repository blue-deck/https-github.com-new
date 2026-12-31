import { saveYachtRecord } from "../../../../../lib/yachtRecordsServer";

type RouteContext = { params: Promise<{ id: string; kind: string }> };

/** Writes something new down about a yacht: a machine, a voyage, an expense … */
export async function POST(request: Request, context: RouteContext) {
  const { id, kind } = await context.params;
  return saveYachtRecord(request, id, kind);
}
