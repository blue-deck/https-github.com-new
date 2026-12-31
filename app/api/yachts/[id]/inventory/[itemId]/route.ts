import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
  wrongField,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { amount } from "../../../../../lib/recordFields";
import {
  authenticateYachtMember,
  logYachtFailure,
  readYacht,
  recordFailure,
} from "../../../../../lib/yachtAccessServer";
import {
  maximumQuantity,
  stockChangeKinds,
} from "../../../../../lib/yachtStock";
import { loadStockHistory } from "../../../../../lib/yachtStockServer";

type RouteContext = { params: Promise<{ id: string; itemId: string }> };

/** What was taken, added and counted lately, and the photos. */
export async function GET(request: Request, context: RouteContext) {
  const { id, itemId } = await context.params;
  return readYacht(request, id, async (member) =>
    isCanonicalUuid(itemId) ? loadStockHistory(member, itemId) : null,
  );
}

/**
 * Takes from the stock, adds to it or says what was counted. The page makes
 * the id: sent once more after a lost answer it counts once.
 */
export async function POST(request: Request, context: RouteContext) {
  const { id: yachtId, itemId } = await context.params;
  const member = await authenticateYachtMember(request, yachtId);
  if ("response" in member) return member.response;
  const { service, user, yacht } = member;

  const limited = memberRateLimit(`stock:${user.id}`, 600, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const { id } = body.value;
  const kind = stockChangeKinds.find((known) => known === body.value.kind);
  const changed = amount(maximumQuantity, 2).read(body.value.amount);
  if (typeof id !== "string" || !isCanonicalUuid(id) || !kind) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  if (typeof changed !== "number") return wrongField("amount");
  if (!isCanonicalUuid(itemId)) return recordFailure("not_found");

  const { data, error } = await service.rpc("bluedeck_change_stock", {
    p_user_id: user.id,
    p_yacht_id: yacht.id,
    p_item_id: itemId,
    p_id: id,
    p_kind: kind,
    p_amount: changed,
  });
  if (error) {
    logYachtFailure("stock_not_changed", error, yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return recordFailure(data?.reason);
  return privateNextResponse.json({
    ok: true,
    quantity: Number(data.quantity),
    toBuy: Number(data.toBuy),
  });
}
