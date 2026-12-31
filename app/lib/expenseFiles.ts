import { formatDay, formatMonth } from "./dates";
import { expenseCategoryLabels, paymentLabels } from "./expenseTexts";
import type { Language } from "./languages";
import { formatMoney, numberText } from "./numbers";
import { pictureOf } from "./pdfPictures";
import {
  recordStyles as styles,
  saveRecordPdf,
  tableBlocks,
} from "./recordPdf";
import { saveFile } from "./saveFile";
import {
  expenseCategories,
  totalsByCurrency,
  type YachtExpenses,
} from "./yachtExpenses";

const texts = {
  en: {
    kind: "Expenses",
    file: "expenses",
    sums: "By purpose",
    all: "Every expense",
    day: "Date",
    what: "Where",
    category: "For",
    paid: "Paid with",
    amount: "Amount",
    currency: "Currency",
    who: "Written by",
    notes: "Notes",
    total: "Total",
    receipt: "Receipt",
    receipts: "Receipts",
    no: "missing",
  },
  tr: {
    kind: "Masraflar",
    file: "masraflar",
    sums: "Ne için",
    all: "Bütün masraflar",
    day: "Tarih",
    what: "Nereden",
    category: "Ne için",
    paid: "Ödeme",
    amount: "Tutar",
    currency: "Para birimi",
    who: "Yazan",
    notes: "Notlar",
    total: "Toplam",
    receipt: "Fiş",
    receipts: "Fişler",
    no: "yok",
  },
} as const;

/** Receipts are tall, and have to stay readable. */
const receipt = { width: 660, height: 880, beside: 3 };

/** One month for the owner: the sums, every expense, and the receipts. */
export async function downloadExpensesPdf(
  { yacht, month, expenses }: YachtExpenses,
  language: Language,
) {
  const t = texts[language];
  const listed = [...expenses].reverse();
  // Receipts have numbers, so that each is found again behind the list.
  const withReceipt = listed.filter(({ photos }) => photos.length);
  const receipts = await Promise.all(
    withReceipt.map(({ photos }) =>
      Promise.all(
        photos.map(({ link }) =>
          pictureOf(link, receipt.width, receipt.height, "#ffffff", true),
        ),
      ),
    ),
  );
  const money = (list: typeof expenses) =>
    totalsByCurrency(list)
      .map(({ currency, amount }) => formatMoney(amount, currency, language))
      .join(" + ");
  await saveRecordPdf({
    kind: t.kind,
    name: yacht.name,
    about: `${formatMonth(month, language)} · ${money(expenses)}`,
    file: `${yacht.name} ${t.file} ${month}`,
    language,
    blocks: (tools) => {
      const { pictures, space, stack, text } = tools;
      return [
        ...tableBlocks(
          tools,
          [
            { label: t.sums, share: 3 },
            { label: t.amount, share: 3 },
          ],
          [
            ...expenseCategories.flatMap((category) => {
              const own = expenses.filter((one) => one.category === category);
              return own.length
                ? [[expenseCategoryLabels[category][language], money(own)]]
                : [];
            }),
            [
              text(t.total, styles.strong),
              text(money(expenses), styles.strong),
            ],
          ],
        ),
        { gap: 22, leads: true, part: text(t.all, styles.heading) },
        ...tableBlocks(
          tools,
          [
            { label: t.day, share: 1.4 },
            { label: t.what, share: 3.4 },
            { label: t.paid, share: 1.5 },
            { label: t.who, share: 1.7 },
            { label: t.receipt, share: 0.9 },
            { label: t.amount, share: 1.6 },
          ],
          [...expenses]
            .reverse()
            .map((expense) => [
              formatDay(expense.day, language),
              stack(
                text(
                  expense.supplier ||
                    expenseCategoryLabels[expense.category][language],
                  styles.strong,
                ),
                text(
                  [
                    expense.supplier
                      ? expenseCategoryLabels[expense.category][language]
                      : "",
                    expense.details,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                  styles.small,
                ),
              ),
              expense.paidWith ? paymentLabels[expense.paidWith][language] : "",
              expense.createdBy,
              expense.photos.length
                ? String(withReceipt.indexOf(expense) + 1)
                : t.no,
              text(
                formatMoney(expense.amount, expense.currency, language),
                styles.strong,
              ),
            ]),
        ).map((block, index) => (index ? block : { ...block, gap: 8 })),
        ...(withReceipt.length
          ? [{ gap: 22, leads: true, part: text(t.receipts, styles.heading) }]
          : []),
        ...withReceipt.flatMap((expense, index) => {
          const files = receipts[index].filter(Boolean);
          const rows = Math.ceil(files.length / receipt.beside);
          return Array.from({ length: rows }, (_, row) => ({
            gap: 14,
            part: stack(
              text(
                row
                  ? ""
                  : [
                      `${index + 1}`,
                      formatDay(expense.day, language),
                      expense.supplier ||
                        expenseCategoryLabels[expense.category][language],
                      formatMoney(expense.amount, expense.currency, language),
                    ].join(" · "),
                styles.strong,
              ),
              space(5),
              pictures(
                files.slice(row * receipt.beside, (row + 1) * receipt.beside),
                receipt.beside,
                receipt.width / receipt.height,
              ),
            ),
          }));
        }),
      ];
    },
  });
}

/** The same month for a spreadsheet, in the way Excel reads it here. */
export async function downloadExpensesSheet(
  { yacht, month, expenses }: YachtExpenses,
  language: Language,
) {
  const t = texts[language];
  const mark = language === "tr" ? ";" : ",";
  const cell = (value: string) => {
    // A text that begins like a formula stays a text.
    const text = /^[=+\-@\t]/.test(value) ? `'${value}` : value;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const rows = [
    [t.day, t.category, t.what, t.amount, t.currency, t.paid, t.who, t.notes],
    ...[...expenses]
      .reverse()
      .map((expense) => [
        expense.day,
        expenseCategoryLabels[expense.category][language],
        expense.supplier,
        numberText(expense.amount, language),
        expense.currency,
        expense.paidWith ? paymentLabels[expense.paidWith][language] : "",
        expense.createdBy,
        expense.details,
      ]),
  ];
  // Excel only reads Turkish letters after this mark.
  const text = `\ufeff${rows.map((row) => row.map(cell).join(mark)).join("\r\n")}\r\n`;
  await saveFile(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
    `${`${yacht.name} ${t.file} ${month}`.replace(/[\\/:*?"<>|]+/g, " ")}.csv`,
  );
}
