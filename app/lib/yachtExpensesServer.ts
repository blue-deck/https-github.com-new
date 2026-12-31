import "server-only";

import {
  amount,
  day,
  needed,
  oneOf,
  words,
  type RecordFields,
} from "./recordFields";
import { loadRecordPhotos } from "./recordPhotosServer";
import type { YachtMember } from "./yachtAccessServer";
import {
  expenseCategories,
  expenseCurrencies,
  maximumExpense,
  paymentWays,
  type Expense,
  type ExpenseCategory,
  type PaymentWay,
} from "./yachtExpenses";
import { nextMonth } from "./yachtLogServer";
import { loadWriters, number, text, writerOf } from "./yachtPeopleServer";

type Row = Record<string, unknown>;

export const expenseFields: RecordFields = {
  day: needed(day),
  amount: needed(amount(maximumExpense, 2)),
  currency: needed(oneOf(expenseCurrencies)),
  category: needed(oneOf(expenseCategories)),
  supplier: words(120),
  paidWith: oneOf(["", ...paymentWays]),
  details: words(2000),
};

/** Expenses of one month. The crew sees the own ones, the captain all. */
export async function loadExpenses(
  member: YachtMember,
  month: string,
): Promise<{ expenses: Expense[]; firstMonth: string | null }> {
  const { service, user, yacht, place } = member;
  const own = place === "captain" ? null : user.id;
  const monthQuery = service
    .from("yacht_expenses")
    .select("*")
    .eq("yacht_id", yacht.id)
    .gte("day", `${month}-01`)
    .lt("day", nextMonth(month));
  const firstQuery = service
    .from("yacht_expenses")
    .select("day")
    .eq("yacht_id", yacht.id);
  const [found, first] = await Promise.all([
    (own ? monthQuery.eq("created_by", own) : monthQuery)
      .order("day", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    (own ? firstQuery.eq("created_by", own) : firstQuery)
      .order("day", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  for (const { error } of [found, first]) if (error) throw error;
  const rows = (found.data || []) as Row[];
  const [names, photos] = await Promise.all([
    loadWriters(service, rows),
    loadRecordPhotos(
      member,
      "expense",
      rows.map((row) => text(row.id)),
    ),
  ]);
  return {
    firstMonth: first.data ? text(first.data.day).slice(0, 7) : null,
    expenses: rows.map((row) => ({
      id: text(row.id),
      day: text(row.day),
      amount: number(row.amount) || 0,
      currency: text(row.currency),
      category: row.category as ExpenseCategory,
      supplier: text(row.supplier),
      paidWith: text(row.paid_with) as PaymentWay | "",
      details: text(row.details),
      photos: photos.get(text(row.id)) || [],
      ...writerOf(row, names, member, false),
    })),
  };
}
