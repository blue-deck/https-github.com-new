"use client";

import Link from "next/link";
import { useState } from "react";
import { ExpiryPill } from "../../../../components/ExpiryPill";
import { useLanguage } from "../../../../components/LanguageProvider";
import { RecordPhotos } from "../../../../components/RecordPhotos";
import { RecordWindow } from "../../../../components/RecordWindow";
import { FieldGroup } from "../../../../components/ui/Form";
import { Loading } from "../../../../components/ui/State";
import { formatMoment } from "../../../../lib/dates";
import { useMemberData } from "../../../../lib/memberApi";
import {
  categoryLabels,
  changeText,
  quantityText,
} from "../../../../lib/stockTexts";
import { placeLabel } from "../../../../lib/yachtPlaces";
import type {
  StockHistory,
  StockItem,
  YachtStock,
} from "../../../../lib/yachtStock";
import styles from "./inventory.module.css";
import { ItemDialog } from "./ItemDialog";

const copy = {
  en: {
    quantity: "On board",
    minimum: "At least",
    toBuy: "To buy",
    place: "Place",
    expires: "Use by",
    part: "Part number",
    supplier: "Supplier",
    equipment: "Belongs to",
    history: "Taken and added",
  },
  tr: {
    quantity: "Yatta olan",
    minimum: "En az",
    toBuy: "Alınacak",
    place: "Yer",
    expires: "Son kullanma",
    part: "Parça numarası",
    supplier: "Tedarikçi",
    equipment: "Ekipman",
    history: "Alınan ve eklenen",
  },
} as const;

/** Everything about one thing in stock, and who took and added what. */
export function ItemWindow({
  data,
  item,
  onClose,
  onChanged,
}: {
  data: YachtStock;
  item: StockItem;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [editing, setEditing] = useState(false);
  const { data: history, error } = useMemberData<StockHistory>(
    `/api/yachts/${data.yacht.id}/inventory/${item.id}`,
  );
  const machine = data.equipment.find(({ id }) => id === item.equipmentId);

  if (editing) {
    return (
      <ItemDialog
        data={data}
        item={item}
        onClose={onClose}
        onSaved={onChanged}
      />
    );
  }
  const much = (amount: number) => quantityText(amount, item.unit, language);
  return (
    <RecordWindow
      title={item.name}
      description={categoryLabels[item.category][language]}
      facts={[
        { label: c.quantity, value: much(item.quantity) },
        item.minimum === null
          ? null
          : { label: c.minimum, value: much(item.minimum) },
        item.toBuy ? { label: c.toBuy, value: much(item.toBuy) } : null,
        { label: c.place, value: placeLabel(item.place, language) },
        item.expiresOn
          ? { label: c.expires, value: <ExpiryPill date={item.expiresOn} /> }
          : null,
        { label: c.part, value: item.partNumber },
        { label: c.supplier, value: item.supplier },
        machine
          ? {
              label: c.equipment,
              value: (
                <Link
                  href={`/yachts/${data.yacht.id}/maintenance/${machine.id}`}
                >
                  {machine.name}
                </Link>
              ),
            }
          : null,
      ]}
      text={item.details}
      writer={item}
      onEdit={() => setEditing(true)}
      onClose={onClose}
    >
      {history ? (
        <>
          <RecordPhotos
            yachtId={data.yacht.id}
            owner={{ kind: "item", id: item.id }}
            photos={history.photos}
            inWindow
            onChanged={onChanged}
          />
          {history.changes.length ? (
            <FieldGroup label={c.history}>
              <ul className={styles.history}>
                {history.changes.map((change) => (
                  <li key={change.id}>
                    <span>{changeText(change, item.unit, language)}</span>
                    <time dateTime={change.at}>
                      {formatMoment(change.at, language)}
                    </time>
                  </li>
                ))}
              </ul>
            </FieldGroup>
          ) : null}
        </>
      ) : error ? null : (
        <Loading rows={2} inCard />
      )}
    </RecordWindow>
  );
}
