"use client";

import { useState } from "react";
import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Field, FieldPair, InputGroup } from "../../../../components/ui/Form";
import { NewPhotos, type NewPhoto } from "../../../../components/ui/NewPhotos";
import { NumberInput } from "../../../../components/ui/NumberInput";
import { localDay } from "../../../../lib/checklists";
import {
  expenseCategoryLabels,
  paymentLabels,
} from "../../../../lib/expenseTexts";
import { memberApi } from "../../../../lib/memberApi";
import { useRecordSaver } from "../../../../lib/useRecordSaver";
import { numberFrom, numberText } from "../../../../lib/numbers";
import { sendRecordPhotos } from "../../../../lib/recordPhotos";
import {
  expenseCategories,
  expenseCurrencies,
  maximumExpense,
  paymentWays,
  type Expense,
  type ExpenseCategory,
  type PaymentWay,
  type YachtExpenses,
} from "../../../../lib/yachtExpenses";
import { newRecordPhotos } from "../../../../lib/yachtRecords";

const copy = {
  en: {
    add: "Add expense",
    edit: "Edit",
    photos: "Receipt",
    amount: "Amount",
    currency: "Currency",
    amountMissing: "Enter the amount.",
    category: "What for?",
    choose: "Choose",
    categoryMissing: "Choose what it was for.",
    day: "Day",
    dayMissing: "Choose the day.",
    dayLate: "This day has not come yet.",
    supplier: "Where?",
    supplierExample: "Milta Marina",
    paid: "Paid with",
    unknown: "Not entered",
    details: "Notes",
    added: "Expense added.",
    saved: "Saved.",
    remove: "Delete this expense?",
    removeText: "The receipt is deleted as well. This cannot be undone.",
    removed: "Expense deleted.",
  },
  tr: {
    add: "Masraf ekle",
    edit: "Düzenle",
    photos: "Fiş",
    amount: "Tutar",
    currency: "Para birimi",
    amountMissing: "Tutarı yazın.",
    category: "Ne için?",
    choose: "Seçin",
    categoryMissing: "Ne için olduğunu seçin.",
    day: "Gün",
    dayMissing: "Günü seçin.",
    dayLate: "Bu gün henüz gelmedi.",
    supplier: "Nereden?",
    supplierExample: "Milta Marina",
    paid: "Nasıl ödendi?",
    unknown: "Girilmedi",
    details: "Notlar",
    added: "Masraf eklendi.",
    saved: "Kaydedildi.",
    remove: "Bu masraf silinsin mi?",
    removeText: "Fişi de silinir. Bu işlem geri alınamaz.",
    removed: "Masraf silindi.",
  },
} as const;

type ExpenseForm = {
  photos: NewPhoto[];
  amount: string;
  currency: string;
  category: ExpenseCategory | "";
  day: string;
  supplier: string;
  paidWith: PaymentWay | "";
  details: string;
};

/** Writes down what was spent, with the receipt, or corrects it. */
export function ExpenseDialog({
  data: { yacht, expenses },
  expense,
  onClose,
  onSaved,
}: {
  data: YachtExpenses;
  expense?: Expense;
  onClose: () => void;
  /** The day the expense stands on now. */
  onSaved: (day: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // Sent once more after a lost answer it stays one expense.
  const [id] = useState(() => expense?.id || crypto.randomUUID());
  const address = `/api/yachts/${yacht.id}/records/expense`;
  const { save } = useRecordSaver();
  return (
    <FormDialog<ExpenseForm>
      title={expense ? c.edit : c.add}
      start={{
        photos: [],
        amount: numberText(expense?.amount ?? null, language),
        // Whoever pays in one currency mostly goes on with it.
        currency:
          expense?.currency ||
          expenses[0]?.currency ||
          (language === "tr" ? "TRY" : "EUR"),
        category: expense?.category || "",
        day: expense?.day || localDay(),
        supplier: expense?.supplier || "",
        paidWith: expense?.paidWith || "",
        details: expense?.details || "",
      }}
      check={({ amount, category, day }) => {
        const spent = numberFrom(amount, language);
        return textsFor(
          [
            spent && spent <= maximumExpense ? "" : "amount",
            category ? "" : "category",
            day && day <= localDay() ? "" : "day",
          ].filter(Boolean),
          {
            amount: c.amountMissing,
            category: c.categoryMissing,
            day: day ? c.dayLate : c.dayMissing,
          },
        );
      }}
      send={async (form, changed) => {
        const { photos, ...fields } = expense ? changed : form;
        const body = {
          ...fields,
          ...("amount" in fields
            ? { amount: numberFrom(form.amount, language) }
            : {}),
        };
        if (expense) {
          await memberApi(`${address}/${id}`, { method: "PATCH", body });
        } else {
          await save(address, id, body);
          const owner = { kind: "expense", id } as const;
          await sendRecordPhotos(yacht.id, owner, photos || []);
        }
        onSaved(form.day);
      }}
      done={expense ? c.saved : c.added}
      removal={
        expense?.mayDelete
          ? {
              title: c.remove,
              text: c.removeText,
              done: c.removed,
              send: async () => {
                await memberApi(`${address}/${id}`, { method: "DELETE" });
                onSaved(expense.day);
              },
            }
          : undefined
      }
      onClose={onClose}
    >
      {({ form, set, problem, disabled, onPreparing }) => (
        <>
          {expense ? null : (
            <NewPhotos
              label={c.photos}
              photos={form.photos}
              most={newRecordPhotos}
              disabled={disabled}
              onChange={(photos) => set("photos", photos)}
              onPreparing={onPreparing}
            />
          )}
          <Field label={c.amount} error={problem("amount")}>
            {(control) => (
              <InputGroup>
                <NumberInput
                  control={control}
                  value={form.amount}
                  placeholder={language === "tr" ? "0,00" : "0.00"}
                  disabled={disabled}
                  onChange={(amount) => set("amount", amount)}
                />
                <select
                  aria-label={c.currency}
                  value={form.currency}
                  disabled={disabled}
                  onChange={(event) => set("currency", event.target.value)}
                >
                  {expenseCurrencies.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </select>
              </InputGroup>
            )}
          </Field>
          <Field label={c.category} error={problem("category")}>
            {(control) => (
              <select
                {...control}
                value={form.category}
                disabled={disabled}
                onChange={(event) =>
                  set("category", event.target.value as ExpenseCategory)
                }
              >
                <option value="" disabled>
                  {c.choose}
                </option>
                {expenseCategories.map((category) => (
                  <option key={category} value={category}>
                    {expenseCategoryLabels[category][language]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={c.supplier} optional>
            {(control) => (
              <input
                {...control}
                value={form.supplier}
                placeholder={c.supplierExample}
                maxLength={120}
                disabled={disabled}
                enterKeyHint="done"
                onChange={(event) => set("supplier", event.target.value)}
              />
            )}
          </Field>
          <FieldPair short>
            <Field label={c.day} error={problem("day")}>
              {(control) => (
                <input
                  {...control}
                  type="date"
                  value={form.day}
                  max={localDay()}
                  disabled={disabled}
                  onChange={(event) => set("day", event.target.value)}
                />
              )}
            </Field>
            <Field label={c.paid}>
              {(control) => (
                <select
                  {...control}
                  value={form.paidWith}
                  disabled={disabled}
                  onChange={(event) =>
                    set("paidWith", event.target.value as PaymentWay)
                  }
                >
                  <option value="">{c.unknown}</option>
                  {paymentWays.map((way) => (
                    <option key={way} value={way}>
                      {paymentLabels[way][language]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </FieldPair>
          <Field label={c.details} optional>
            {(control) => (
              <textarea
                {...control}
                rows={2}
                value={form.details}
                maxLength={2000}
                disabled={disabled}
                onChange={(event) => set("details", event.target.value)}
              />
            )}
          </Field>
        </>
      )}
    </FormDialog>
  );
}
