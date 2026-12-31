import { localDay } from "./checklists";
import { formatDay } from "./dates";
import type { Language } from "./languages";
import {
  recordStyles as styles,
  saveRecordPdf,
  tableBlocks,
} from "./recordPdf";
import { categoryLabels, quantityText } from "./stockTexts";
import { placeLabel } from "./yachtPlaces";
import { itemCategories, missingAmount, type StockItem } from "./yachtStock";

const texts = {
  en: {
    stock: "Inventory",
    missing: "Shopping list",
    items: (count: number) => (count === 1 ? "1 item" : `${count} items`),
    what: "What",
    where: "Where",
    amount: "On board",
    least: "At least",
    toBuy: "To buy",
    until: "Use by",
    supplier: "Supplier",
  },
  tr: {
    stock: "Envanter",
    missing: "Alınacaklar",
    items: (count: number) => `${count} kalem`,
    what: "Ne",
    where: "Nerede",
    amount: "Yatta olan",
    least: "En az",
    toBuy: "Alınacak",
    until: "Son kullanma",
    supplier: "Tedarikçi",
  },
} as const;

/** The whole stock by kind, or what has to be bought. */
export async function downloadStockPdf(
  yachtName: string,
  items: readonly StockItem[],
  missing: boolean,
  language: Language,
) {
  const t = texts[language];
  const kind = missing ? t.missing : t.stock;
  const much = (amount: number, item: StockItem) =>
    quantityText(amount, item.unit, language);
  await saveRecordPdf({
    kind,
    name: yachtName,
    about: `${formatDay(localDay(), language)} · ${t.items(items.length)}`,
    file: `${yachtName} ${kind}`,
    language,
    blocks: (tools) => {
      const { stack, text } = tools;
      const what = (item: StockItem) =>
        stack(
          text(item.name, styles.strong),
          text(item.partNumber, styles.small),
        );
      return itemCategories.flatMap((category, index) => {
        const listed = items.filter((item) => item.category === category);
        if (!listed.length) return [];
        return [
          {
            gap: index ? 20 : 0,
            leads: true,
            part: text(categoryLabels[category][language], styles.heading),
          },
          ...(missing
            ? tableBlocks(
                tools,
                [
                  { label: t.what, share: 4 },
                  { label: t.toBuy, share: 1.6 },
                  { label: t.amount, share: 1.6 },
                  { label: t.supplier, share: 2.4 },
                ],
                listed.map((item) => [
                  what(item),
                  text(much(missingAmount(item), item), styles.strong),
                  much(item.quantity, item),
                  item.supplier,
                ]),
              )
            : tableBlocks(
                tools,
                [
                  { label: t.what, share: 3.6 },
                  { label: t.where, share: 2 },
                  { label: t.amount, share: 1.5 },
                  { label: t.least, share: 1.3 },
                  { label: t.until, share: 1.5 },
                ],
                listed.map((item) => [
                  what(item),
                  placeLabel(item.place, language),
                  text(much(item.quantity, item), styles.strong),
                  item.minimum === null ? "" : much(item.minimum, item),
                  formatDay(item.expiresOn, language),
                ]),
              )
          ).map((block, at) => (at ? block : { ...block, gap: 8 })),
        ];
      });
    },
  });
}
