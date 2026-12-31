import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { readYachtDocument } from "../../../../lib/yachtDocumentRequest";
import {
  loadYachtDocuments,
  yachtDocumentRow,
  yachtFileExists,
} from "../../../../lib/yachtDocumentsServer";
import {
  authenticateYachtMember,
  authenticateYachtOwner,
  logYachtFailure,
} from "../../../../lib/yachtAccessServer";

type RouteContext = { params: Promise<{ id: string }> };

const maximumYachtDocuments = 250;

/**
 * The papers of the yacht with a temporary link to each file. The crew sees
 * those the captain shows to them.
 */
export async function GET(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member.response;
  const { service, yacht } = member;
  const isCaptain = member.place === "captain";

  try {
    return privateNextResponse.json({
      ok: true,
      yacht: { id: yacht.id, name: yacht.name || "" },
      isCaptain,
      documents: await loadYachtDocuments(service, yacht.id, {
        sharedOnly: !isCaptain,
      }),
    });
  } catch (error) {
    logYachtFailure("documents_load_failed", error, yacht.id);
    return apiFailure(
      "The documents could not be loaded. Please try again.",
      500,
    );
  }
}

/** Adds a document whose file the captain has just uploaded. */
export async function POST(request: Request, context: RouteContext) {
  const owner = await authenticateYachtOwner(
    request,
    (await context.params).id,
  );
  if ("response" in owner) return owner.response;
  const { service, user, yacht } = owner;

  const limited = memberRateLimit(`document:${user.id}`, 60, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 16 * 1024);
  if ("response" in body) return body.response;
  const document = readYachtDocument(body.value);
  if ("problem" in document) {
    return apiFailure(document.problem, 400, document.code);
  }

  try {
    if (
      !document.file ||
      !(await yachtFileExists(service, yacht.id, document.file.path))
    ) {
      return apiFailure("Choose the file again.", 400, "file_missing");
    }
    // Every file has its own path. When this one is known, the answer to an
    // earlier attempt was lost and the captain has sent the form again.
    const earlier = await service
      .from("yacht_documents")
      .update(yachtDocumentRow(document))
      .eq("yacht_id", yacht.id)
      .eq("file_url", document.file.path)
      .select("id");
    if (earlier.error) throw earlier.error;
    if (earlier.data?.length) {
      return privateNextResponse.json({
        ok: true,
        documentId: earlier.data[0].id,
      });
    }

    const existing = await service
      .from("yacht_documents")
      .select("id", { count: "exact", head: true })
      .eq("yacht_id", yacht.id);
    if (existing.error) throw existing.error;
    if ((existing.count || 0) >= maximumYachtDocuments) {
      return apiFailure(
        "A yacht can have up to 250 documents.",
        409,
        "document_limit",
      );
    }

    const id = crypto.randomUUID();
    const { error } = await service.from("yacht_documents").insert({
      ...yachtDocumentRow(document),
      id,
      yacht_id: yacht.id,
      uploaded_by: user.id,
    });
    if (error) throw error;
    return privateNextResponse.json(
      { ok: true, documentId: id },
      { status: 201 },
    );
  } catch (error) {
    logYachtFailure("document_create_failed", error, yacht.id);
    return apiFailure(
      "The document could not be saved. Please try again.",
      500,
    );
  }
}
