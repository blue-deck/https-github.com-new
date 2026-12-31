import { after } from "next/server";
import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { drainStorageDeletions } from "../../../../../lib/storageDeletionServer";
import { readYachtDocumentChange } from "../../../../../lib/yachtDocumentRequest";
import {
  yachtDocumentRow,
  yachtFileExists,
} from "../../../../../lib/yachtDocumentsServer";
import {
  authenticateYachtOwner,
  logYachtFailure,
} from "../../../../../lib/yachtAccessServer";

type RouteContext = { params: Promise<{ id: string; documentId: string }> };

/** Changes a document; with a new file it is the renewed version. */
export async function PATCH(request: Request, context: RouteContext) {
  const target = await findDocument(request, context);
  if ("response" in target) return target.response;
  const { service, yacht, documentId } = target;

  const body = await readMemberJson(request, 16 * 1024);
  if ("response" in body) return body.response;
  const change = readYachtDocumentChange(body.value);
  if ("problem" in change) {
    return apiFailure(change.problem, 400, change.code);
  }
  const row = yachtDocumentRow(change);
  if (!Object.keys(row).length) return privateNextResponse.json({ ok: true });

  try {
    if (
      change.file &&
      !(await yachtFileExists(service, yacht.id, change.file.path))
    ) {
      return apiFailure("Choose the file again.", 400, "file_missing");
    }
    const { data, error } = await service
      .from("yacht_documents")
      .update(row)
      .eq("id", documentId)
      .eq("yacht_id", yacht.id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return documentNotFound();
  } catch (error) {
    logYachtFailure("document_change_failed", error, yacht.id);
    return apiFailure(
      "The document could not be saved. Please try again.",
      500,
    );
  }
  if (change.file) removeOldFiles(target);
  return privateNextResponse.json({ ok: true });
}

export async function DELETE(request: Request, context: RouteContext) {
  const target = await findDocument(request, context);
  if ("response" in target) return target.response;
  const { service, yacht, documentId } = target;

  const { data, error } = await service
    .from("yacht_documents")
    .delete()
    .eq("id", documentId)
    .eq("yacht_id", yacht.id)
    .select("id")
    .maybeSingle();
  if (error) {
    logYachtFailure("document_delete_failed", error, yacht.id);
    return apiFailure(
      "The document could not be deleted. Please try again.",
      500,
    );
  }
  if (!data) return documentNotFound();
  removeOldFiles(target);
  return privateNextResponse.json({ ok: true });
}

async function findDocument(request: Request, context: RouteContext) {
  const params = await context.params;
  const owner = await authenticateYachtOwner(request, params.id);
  if ("response" in owner) return owner;
  const documentId = params.documentId.trim().toLowerCase();
  if (!isCanonicalUuid(documentId)) return { response: documentNotFound() };
  const limited = memberRateLimit(`document:${owner.user.id}`, 60, 600_000);
  return limited ? { response: limited } : { ...owner, documentId };
}

/** The database has queued the file whose record was changed or deleted. */
function removeOldFiles({
  service,
  yacht,
}: Pick<
  Exclude<Awaited<ReturnType<typeof findDocument>>, { response: Response }>,
  "service" | "yacht"
>) {
  after(async () => {
    try {
      await drainStorageDeletions(service, Date.now() + 15_000);
    } catch (error) {
      logYachtFailure("document_file_pending", error, yacht.id);
    }
  });
}

function documentNotFound() {
  return apiFailure(
    "This document no longer exists.",
    404,
    "document_not_found",
  );
}
