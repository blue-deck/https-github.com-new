import type { RecordPhoto, RecordWriter, YachtPlaceOf } from "./yachtRecords";

/** What was spent for a yacht, month by month. */

export const expenseCategories = [
  "fuel",
  "provisions",
  "marina",
  "maintenance",
  "crew",
  "guests",
  "agent",
  "transport",
  "communication",
  "other",
] as const;
export type ExpenseCategory = (typeof expenseCategories)[number];

/** How it was paid; "own" is money somebody gets back. */
export const paymentWays = ["card", "cash", "transfer", "own"] as const;
export type PaymentWay = (typeof paymentWays)[number];

export const expenseCurrencies = [
  "EUR",
  "TRY",
  "USD",
  "GBP",
  "AED",
  "AUD",
  "CAD",
  "CHF",
  "DKK",
  "NOK",
  "PLN",
  "RON",
  "SEK",
] as const;

export const maximumExpense = 99_999_999;

export type Expense = RecordWriter & {
  id: string;
  day: string;
  amount: number;
  currency: string;
  category: ExpenseCategory;
  supplier: string;
  paidWith: PaymentWay | "";
  details: string;
  photos: RecordPhoto[];
};

export type YachtExpenses = YachtPlaceOf & {
  month: string;
  firstMonth: string | null;
  expenses: Expense[];
};

/** Money of different countries is never added up. */
export function totalsByCurrency(expenses: readonly Expense[]) {
  const totals = new Map<string, number>();
  for (const { currency, amount } of expenses) {
    totals.set(currency, (totals.get(currency) || 0) + amount);
  }
  return [...totals]
    .map(([currency, amount]) => ({
      currency,
      amount: Math.round(amount * 100) / 100,
    }))
    .sort((first, second) => second.amount - first.amount);
}
