import "server-only";

import {
  amount,
  day,
  link,
  needed,
  oneOf,
  words,
  type RecordFields,
} from "./recordFields";
import { loadFirstPhotos, loadRecordPhotos } from "./recordPhotosServer";
import type { YachtMember } from "./yachtAccessServer";
import {
  loadNames,
  loadWriters,
  number,
  text,
  writerOf,
} from "./yachtPeopleServer";
import {
  itemCategories,
  itemUnits,
  maximumQuantity,
  missingAmount,
  type ItemCategory,
  type ItemUnit,
  type StockChange,
  type StockHistory,
  type StockItem,
} from "./yachtStock";

type Row = Record<string, unknown>;

const quantity = amount(maximumQuantity, 2);
/** Nothing sent means nothing there, not an unknown amount. */
const countedQuantity = {
  read: (value: unknown) => {
    const read = quantity.read(value);
    return read === null ? 0 : read;
  },
};
/** A minimum of nothing is none. */
const minimum = {
  read: (value: unknown) => {
    const read = quantity.read(value);
    return read === 0 ? null : read;
  },
};

export const itemFields: RecordFields = {
  name: needed(words(120)),
  category: needed(oneOf(itemCategories)),
  place: words(80),
  unit: oneOf(itemUnits),
  quantity: countedQuantity,
  minimum,
  toBuy: countedQuantity,
  partNumber: words(80),
  supplier: words(120),
  expiresOn: day,
  details: words(2000),
  equipmentId: link,
};

/** Every item; one answer of the database has at most 1000 rows. */
async function allItems({ service, yacht }: YachtMember, columns: string) {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await service
      .from("yacht_items")
      .select(columns)
      .eq("yacht_id", yacht.id)
      .order("name")
      .order("id")
      .range(rows.length, rows.length + 999);
    if (error) throw error;
    rows.push(...((data || []) as unknown as Row[]));
    if ((data || []).length < 1000) return rows;
  }
}

export async function loadStock(member: YachtMember): Promise<StockItem[]> {
  const { service } = member;
  const rows = await allItems(member, "*");
  const [names, photos] = await Promise.all([
    loadWriters(service, rows),
    loadFirstPhotos(
      service,
      "item",
      rows.map((row) => text(row.id)),
    ),
  ]);
  return rows.map((row) => ({
    id: text(row.id),
    name: text(row.name),
    category: row.category as ItemCategory,
    place: text(row.place),
    unit: row.unit as ItemUnit,
    quantity: number(row.quantity) || 0,
    minimum: number(row.minimum),
    toBuy: number(row.to_buy) || 0,
    partNumber: text(row.part_number),
    supplier: text(row.supplier),
    expiresOn: text(row.expires_on) || null,
    details: text(row.details),
    equipmentId: text(row.equipment_id),
    photo: photos.get(text(row.id)) || "",
    ...writerOf(row, names, member, true),
  }));
}

/** What was taken, added and counted lately, and the photos. */
export async function loadStockHistory(
  member: YachtMember,
  itemId: string,
): Promise<StockHistory | null> {
  const { service, yacht } = member;
  const [item, changes, photos] = await Promise.all([
    service
      .from("yacht_items")
      .select("id")
      .eq("id", itemId)
      .eq("yacht_id", yacht.id)
      .maybeSingle(),
    service
      .from("yacht_item_changes")
      .select("id,kind,amount,quantity,created_by,created_at")
      .eq("item_id", itemId)
      .order("created_at", { ascending: false })
      .limit(30),
    loadRecordPhotos(member, "item", [itemId]),
  ]);
  for (const { error } of [item, changes]) if (error) throw error;
  if (!item.data) return null;
  const rows = (changes.data || []) as Row[];
  const names = await loadNames(
    service,
    rows.map((row) => row.created_by),
  );
  return {
    changes: rows.map((row) => ({
      id: text(row.id),
      kind: row.kind as StockChange["kind"],
      amount: number(row.amount) || 0,
      quantity: number(row.quantity) || 0,
      by: names.accounts.get(text(row.created_by)) || "",
      at: text(row.created_at),
    })),
    photos: photos.get(itemId) || [],
  };
}

/** For the overview: how many there are, are missing, and are out of date. */
export async function countStock(member: YachtMember, today: string) {
  const rows = await allItems(member, "quantity,minimum,to_buy,expires_on");
  return {
    items: rows.length,
    missing: rows.filter(
      (row) =>
        missingAmount({
          quantity: number(row.quantity) || 0,
          minimum: number(row.minimum),
          toBuy: number(row.to_buy) || 0,
        }) > 0,
    ).length,
    expired: rows.filter(
      (row) =>
        Number(row.quantity) > 0 &&
        typeof row.expires_on === "string" &&
        row.expires_on < today,
    ).length,
  };
}
