import type { RecordPhoto, RecordWriter, YachtPlaceOf } from "./yachtRecords";

/** What there is on board, and what has to be bought. */

export const itemCategories = [
  "spares",
  "consumables",
  "safety",
  "medical",
  "tools",
  "deck",
  "cleaning",
  "galley",
  "provisions",
  "drinks",
  "guests",
  "other",
] as const;
export type ItemCategory = (typeof itemCategories)[number];

export const itemUnits = [
  "piece",
  "pack",
  "box",
  "bottle",
  "can",
  "set",
  "pair",
  "litre",
  "kilo",
  "metre",
  "roll",
] as const;
export type ItemUnit = (typeof itemUnits)[number];

export const maximumQuantity = 999_999;

export type StockItem = RecordWriter & {
  id: string;
  name: string;
  category: ItemCategory;
  place: string;
  unit: ItemUnit;
  quantity: number;
  /** With less than this it stands on the shopping list. */
  minimum: number | null;
  /** What somebody wants to have bought besides. */
  toBuy: number;
  partNumber: string;
  supplier: string;
  expiresOn: string | null;
  details: string;
  /** The machine a spare part belongs to. */
  equipmentId: string;
  photo: string;
};

export const stockChangeKinds = ["used", "added", "counted"] as const;
export type StockChangeKind = (typeof stockChangeKinds)[number];

export type StockChange = {
  id: string;
  kind: StockChangeKind;
  amount: number;
  /** What there was afterwards. */
  quantity: number;
  by: string;
  at: string;
};

export type YachtStock = YachtPlaceOf & {
  items: StockItem[];
  equipment: Array<{ id: string; name: string }>;
  places: string[];
};

/** What only the window of one item shows. */
export type StockHistory = { changes: StockChange[]; photos: RecordPhoto[] };

/** How much of it has to be bought. */
export function missingAmount({
  quantity,
  minimum,
  toBuy,
}: Pick<StockItem, "quantity" | "minimum" | "toBuy">) {
  const short = minimum !== null && quantity < minimum ? minimum - quantity : 0;
  return Math.round(Math.max(toBuy, short) * 100) / 100;
}

/** What one more tap on − or + means: whole pieces, or half a litre. */
export function stepOf(unit: ItemUnit) {
  return unit === "litre" || unit === "kilo" || unit === "metre" ? 0.5 : 1;
}
