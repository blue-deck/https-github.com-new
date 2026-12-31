"use client";

import { useState } from "react";
import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Field } from "../../../../components/ui/Form";
import { NumberInput } from "../../../../components/ui/NumberInput";
import { memberApi } from "../../../../lib/memberApi";
import { numberFrom, numberText } from "../../../../lib/numbers";
import { unitLabel } from "../../../../lib/stockTexts";
import {
  maximumQuantity,
  missingAmount,
  type StockItem,
} from "../../../../lib/yachtStock";

const copy = {
  en: {
    title: "Bought",
    amount: "How much came on board?",
    wrong: "Enter an amount.",
    done: "Added to the stock.",
  },
  tr: {
    title: "Alındı",
    amount: "Yata ne kadar geldi?",
    wrong: "Bir miktar yazın.",
    done: "Stoka eklendi.",
  },
} as const;

/** What was bought goes from the shopping list into the stock. */
export function BoughtDialog({
  item,
  address,
  onClose,
  onSaved,
}: {
  item: StockItem;
  address: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // Sent once more after a lost answer it counts once.
  const [id] = useState(() => crypto.randomUUID());
  return (
    <FormDialog<{ amount: string }>
      title={c.title}
      description={item.name}
      start={{ amount: numberText(missingAmount(item), language) }}
      check={({ amount }) => {
        const bought = numberFrom(amount, language);
        return textsFor(bought && bought <= maximumQuantity ? [] : ["amount"], {
          amount: c.wrong,
        });
      }}
      send={async ({ amount }) => {
        await memberApi(`${address}/${item.id}`, {
          method: "POST",
          body: { id, kind: "added", amount: numberFrom(amount, language) },
        });
        onSaved();
      }}
      alwaysSend
      sendLabel={c.title}
      done={c.done}
      onClose={onClose}
    >
      {({ form, set, problem, disabled }) => (
        <Field label={c.amount} error={problem("amount")}>
          {(control) => (
            <NumberInput
              control={control}
              value={form.amount}
              unit={unitLabel(item.unit, language)}
              disabled={disabled}
              onChange={(amount) => set("amount", amount)}
            />
          )}
        </Field>
      )}
    </FormDialog>
  );
}
