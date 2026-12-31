import "server-only";

import { after } from "next/server";
import { isCanonicalUuid } from "./activeBearerClaims";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
  refusedWordsFailure,
  wrongField,
} from "./memberRequestServer";
import { privateNextResponse } from "./privateApiResponse";
import { readRecord, type RecordFields } from "./recordFields";
import { hasRefusedWords } from "./refusedWords";
import { drainStorageDeletions } from "./storageDeletionServer";
import {
  authenticateYachtMember,
  logYachtFailure,
  recordFailure,
  type YachtMember,
} from "./yachtAccessServer";
import {
  equipmentFields,
  serviceFields,
  serviceRecordFields,
} from "./yachtCareServer";
import { expenseFields } from "./yachtExpensesServer";
import { logFields } from "./yachtLogServer";
import { yachtRecordKinds, type YachtRecordKind } from "./yachtRecords";
import { itemFields } from "./yachtStockServer";

const fieldsOf: Record<YachtRecordKind, RecordFields> = {
  equipment: equipmentFields,
  service: serviceFields,
  "service-record": serviceRecordFields,
  item: itemFields,
  log: logFields,
  expense: expenseFields,
};

/**
 * Writes a record down, or changes what was sent of the one with this id. The
 * page makes the id of a new one: sent once more after a lost answer it stays
 * one record.
 */
export async function saveYachtRecord(
  request: Request,
  yachtId: string,
  rawKind: string,
  recordId?: string,
) {
  const asked = await openRecords(request, yachtId, rawKind);
  if ("response" in asked) return asked.response;
  const { member, kind } = asked;

  const body = await readMemberJson(request, 48 * 1024);
  if ("response" in body) return body.response;
  const id = recordId ?? body.value.id;
  if (typeof id !== "string" || !isCanonicalUuid(id)) {
    return recordId
      ? recordFailure("not_found")
      : apiFailure("The request is not valid.", 400, "invalid_request");
  }
  const read = readRecord(fieldsOf[kind], body.value, !recordId);
  if ("wrong" in read) return wrongField(read.wrong);

  const { data, error } = await member.service.rpc(
    "bluedeck_save_yacht_record",
    {
      p_user_id: member.user.id,
      p_yacht_id: member.yacht.id,
      p_kind: kind,
      p_id: id,
      p_is_new: !recordId,
      p_change: read.record,
    },
  );
  if (error) {
    if (hasRefusedWords(error)) return refusedWordsFailure();
    logYachtFailure(`${kind}_save_failed`, error, member.yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return recordFailure(data?.reason);
  return privateNextResponse.json(
    { ok: true, id },
    { status: recordId ? 200 : 201 },
  );
}

export async function deleteYachtRecord(
  request: Request,
  yachtId: string,
  rawKind: string,
  recordId: string,
) {
  const asked = await openRecords(request, yachtId, rawKind);
  if ("response" in asked) return asked.response;
  const { service, user, yacht } = asked.member;
  if (!isCanonicalUuid(recordId)) return recordFailure("not_found");

  const { data, error } = await service.rpc("bluedeck_delete_yacht_record", {
    p_user_id: user.id,
    p_yacht_id: yacht.id,
    p_kind: asked.kind,
    p_id: recordId,
  });
  if (error) {
    logYachtFailure(`${asked.kind}_delete_failed`, error, yacht.id);
    return apiFailure("This could not be deleted. Please try again.", 500);
  }
  if (data?.ok !== true) return recordFailure(data?.reason);
  emptyStorageSoon(asked.member);
  return privateNextResponse.json({ ok: true });
}

/** With a record its photos go, once the answer is out. */
export function emptyStorageSoon({ service, yacht }: YachtMember) {
  after(async () => {
    try {
      await drainStorageDeletions(service, Date.now() + 15_000);
    } catch (error) {
      logYachtFailure("record_photos_pending", error, yacht.id);
    }
  });
}

async function openRecords(
  request: Request,
  yachtId: string,
  rawKind: string,
): Promise<
  { member: YachtMember; kind: YachtRecordKind } | { response: Response }
> {
  const member = await authenticateYachtMember(request, yachtId);
  if ("response" in member) return member;
  const kind = yachtRecordKinds.find((known) => known === rawKind);
  if (!kind) return { response: recordFailure("not_found") };
  const limited = memberRateLimit(`records:${member.user.id}`, 300, 600_000);
  return limited ? { response: limited } : { member, kind };
}
