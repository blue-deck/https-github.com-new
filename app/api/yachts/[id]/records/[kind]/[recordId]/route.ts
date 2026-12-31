import {
  deleteYachtRecord,
  saveYachtRecord,
} from "../../../../../../lib/yachtRecordsServer";

type RouteContext = {
  params: Promise<{ id: string; kind: string; recordId: string }>;
};

/** Changes what was sent of a record, and nothing else. */
export async function PATCH(request: Request, context: RouteContext) {
  const { id, kind, recordId } = await context.params;
  return saveYachtRecord(request, id, kind, recordId);
}

/** Deletes a record with its photos. */
export async function DELETE(request: Request, context: RouteContext) {
  const { id, kind, recordId } = await context.params;
  return deleteYachtRecord(request, id, kind, recordId);
}
