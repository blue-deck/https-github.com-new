"use client";

import { useState } from "react";
import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { PlaceField } from "../../../../components/PlaceField";
import {
  Field,
  FieldPair,
  InputGroup,
  MoreFields,
} from "../../../../components/ui/Form";
import { NewPhotos, type NewPhoto } from "../../../../components/ui/NewPhotos";
import { NumberInput } from "../../../../components/ui/NumberInput";
import { memberApi } from "../../../../lib/memberApi";
import { useRecordSaver } from "../../../../lib/useRecordSaver";
import { numberFrom, numberText } from "../../../../lib/numbers";
import { sendRecordPhotos } from "../../../../lib/recordPhotos";
import { categoryLabels, unitLabel } from "../../../../lib/stockTexts";
import { placeFrom, placeLabel } from "../../../../lib/yachtPlaces";
import { newRecordPhotos } from "../../../../lib/yachtRecords";
import {
  itemCategories,
  itemUnits,
  maximumQuantity,
  type ItemCategory,
  type ItemUnit,
  type StockItem,
  type YachtStock,
} from "../../../../lib/yachtStock";

const copy = {
  en: {
    add: "Add item",
    edit: "Edit",
    name: "What is it?",
    nameExample: "Oil filter",
    nameMissing: "Say what it is.",
    category: "Kind",
    choose: "Choose",
    categoryMissing: "Choose the kind.",
    quantity: "How much is there?",
    unit: "Unit",
    minimum: "At least",
    minimumHint: "With less than this it goes on the shopping list by itself.",
    toBuy: "To buy",
    wrong: "Enter an amount.",
    more: "Add details",
    expires: "Use by",
    part: "Part number",
    supplier: "Supplier",
    equipment: "Belongs to",
    none: "Nothing in particular",
    details: "Notes",
    photos: "Photos",
    added: "Item added.",
    saved: "Saved.",
    remove: "Delete this item?",
    removeText:
      "What was taken and added and its photos are deleted as well. This cannot be undone.",
    removed: "Item deleted.",
  },
  tr: {
    add: "Kalem ekle",
    edit: "Düzenle",
    name: "Bu ne?",
    nameExample: "Yağ filtresi",
    nameMissing: "Ne olduğunu yazın.",
    category: "Tür",
    choose: "Seçin",
    categoryMissing: "Türünü seçin.",
    quantity: "Ne kadar var?",
    unit: "Birim",
    minimum: "En az",
    minimumHint: "Altına düşünce alınacaklar listesine kendiliğinden girer.",
    toBuy: "Alınacak",
    wrong: "Bir miktar yazın.",
    more: "Ayrıntı ekle",
    expires: "Son kullanma tarihi",
    part: "Parça numarası",
    supplier: "Tedarikçi",
    equipment: "Hangi ekipmanın?",
    none: "Belirli değil",
    details: "Notlar",
    photos: "Fotoğraflar",
    added: "Kalem eklendi.",
    saved: "Kaydedildi.",
    remove: "Bu kalem silinsin mi?",
    removeText:
      "Alınan ve eklenen miktarların geçmişi ile fotoğraflar da silinir. Bu işlem geri alınamaz.",
    removed: "Kalem silindi.",
  },
} as const;

type ItemForm = {
  name: string;
  category: ItemCategory | "";
  quantity: string;
  unit: ItemUnit;
  minimum: string;
  toBuy: string;
  place: string;
  expiresOn: string;
  partNumber: string;
  supplier: string;
  equipmentId: string;
  details: string;
  photos: NewPhoto[];
};

const amounts = ["quantity", "minimum", "toBuy"] as const;

/** Adds something to the stock, or changes what is known about it. */
export function ItemDialog({
  data: { yacht, equipment, places },
  item,
  wanted = false,
  onClose,
  onSaved,
}: {
  data: YachtStock;
  item?: StockItem;
  /** It is about to be bought. */
  wanted?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // Sent once more after a lost answer nothing is there twice.
  const [ids] = useState(() => ({
    item: item?.id || crypto.randomUUID(),
    count: crypto.randomUUID(),
  }));
  const [more, setMore] = useState(
    Boolean(
      item &&
      (item.expiresOn ||
        item.partNumber ||
        item.supplier ||
        item.details ||
        item.equipmentId),
    ),
  );
  const address = `/api/yachts/${yacht.id}/records/item`;
  const { save } = useRecordSaver();

  return (
    <FormDialog<ItemForm>
      title={item ? c.edit : c.add}
      start={{
        name: item?.name || "",
        category: item?.category || "",
        quantity: item
          ? numberText(item.quantity, language)
          : wanted
            ? "0"
            : "1",
        unit: item?.unit || "piece",
        minimum: numberText(item?.minimum ?? null, language),
        toBuy: numberText(item?.toBuy || (wanted ? 1 : null), language),
        place: placeLabel(item?.place || "", language),
        expiresOn: item?.expiresOn || "",
        partNumber: item?.partNumber || "",
        supplier: item?.supplier || "",
        equipmentId: item?.equipmentId || "",
        details: item?.details || "",
        photos: [],
      }}
      check={(form) =>
        textsFor(
          [
            form.name.trim() ? "" : "name",
            form.category ? "" : "category",
            ...amounts.filter((name) => {
              const amount = numberFrom(form[name], language);
              return amount === undefined || (amount || 0) > maximumQuantity;
            }),
          ].filter(Boolean),
          {
            name: c.nameMissing,
            category: c.categoryMissing,
            quantity: c.wrong,
            minimum: c.wrong,
            toBuy: c.wrong,
          },
        )
      }
      send={async (form, changed) => {
        const { photos, quantity, ...fields } = item ? changed : form;
        const body = {
          ...fields,
          ...("place" in fields ? { place: placeFrom(form.place) } : {}),
          ...Object.fromEntries(
            (["minimum", "toBuy"] as const)
              .filter((name) => name in fields)
              .map((name) => [name, numberFrom(form[name], language)]),
          ),
        };
        const counted = numberFrom(form.quantity, language) || 0;
        if (item) {
          if (Object.keys(body).length) {
            await memberApi(`${address}/${ids.item}`, {
              method: "PATCH",
              body,
            });
          }
          // What there is changes like any other count, and is remembered.
          if (quantity !== undefined) {
            await memberApi(`/api/yachts/${yacht.id}/inventory/${ids.item}`, {
              method: "POST",
              body: { id: ids.count, kind: "counted", amount: counted },
            });
          }
        } else {
          const again = await save(address, ids.item, {
            ...body,
            quantity: counted,
          });
          // A change leaves out what there is: that is counted.
          if (again) {
            await memberApi(`/api/yachts/${yacht.id}/inventory/${ids.item}`, {
              method: "POST",
              body: {
                id: crypto.randomUUID(),
                kind: "counted",
                amount: counted,
              },
            });
          }
          const owner = { kind: "item", id: ids.item } as const;
          await sendRecordPhotos(yacht.id, owner, photos || []);
        }
        onSaved();
      }}
      done={item ? c.saved : c.added}
      removal={
        item?.mayDelete
          ? {
              title: c.remove,
              text: c.removeText,
              done: c.removed,
              send: async () => {
                await memberApi(`${address}/${ids.item}`, { method: "DELETE" });
                onSaved();
              },
            }
          : undefined
      }
      onClose={onClose}
    >
      {({ form, set, problem, disabled, onPreparing }) => (
        <>
          <Field label={c.name} error={problem("name")}>
            {(control) => (
              <input
                {...control}
                value={form.name}
                placeholder={c.nameExample}
                maxLength={120}
                disabled={disabled}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(event) => set("name", event.target.value)}
              />
            )}
          </Field>
          <Field label={c.category} error={problem("category")}>
            {(control) => (
              <select
                {...control}
                value={form.category}
                disabled={disabled}
                onChange={(event) =>
                  set("category", event.target.value as ItemCategory)
                }
              >
                <option value="" disabled>
                  {c.choose}
                </option>
                {itemCategories.map((category) => (
                  <option key={category} value={category}>
                    {categoryLabels[category][language]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={c.quantity} error={problem("quantity")}>
            {(control) => (
              <InputGroup>
                <NumberInput
                  control={control}
                  value={form.quantity}
                  disabled={disabled}
                  onChange={(quantity) => set("quantity", quantity)}
                />
                <select
                  aria-label={c.unit}
                  value={form.unit}
                  disabled={disabled}
                  onChange={(event) =>
                    set("unit", event.target.value as ItemUnit)
                  }
                >
                  {itemUnits.map((unit) => (
                    <option key={unit} value={unit}>
                      {unitLabel(unit, language)}
                    </option>
                  ))}
                </select>
              </InputGroup>
            )}
          </Field>
          <FieldPair>
            <Field
              label={c.minimum}
              hint={c.minimumHint}
              error={problem("minimum")}
              optional
            >
              {(control) => (
                <NumberInput
                  control={control}
                  value={form.minimum}
                  unit={unitLabel(form.unit, language)}
                  disabled={disabled}
                  onChange={(minimum) => set("minimum", minimum)}
                />
              )}
            </Field>
            <Field label={c.toBuy} error={problem("toBuy")} optional>
              {(control) => (
                <NumberInput
                  control={control}
                  value={form.toBuy}
                  unit={unitLabel(form.unit, language)}
                  disabled={disabled}
                  onChange={(toBuy) => set("toBuy", toBuy)}
                />
              )}
            </Field>
          </FieldPair>
          <PlaceField
            value={form.place}
            places={places}
            disabled={disabled}
            onChange={(place) => set("place", place)}
          />
          <MoreFields label={c.more} open={more} onToggle={setMore}>
            <Field label={c.expires} optional>
              {(control) => (
                <input
                  {...control}
                  type="date"
                  value={form.expiresOn}
                  disabled={disabled}
                  onChange={(event) => set("expiresOn", event.target.value)}
                />
              )}
            </Field>
            <FieldPair>
              <Field label={c.part} optional>
                {(control) => (
                  <input
                    {...control}
                    value={form.partNumber}
                    maxLength={80}
                    disabled={disabled}
                    autoComplete="off"
                    onChange={(event) => set("partNumber", event.target.value)}
                  />
                )}
              </Field>
              <Field label={c.supplier} optional>
                {(control) => (
                  <input
                    {...control}
                    value={form.supplier}
                    maxLength={120}
                    disabled={disabled}
                    onChange={(event) => set("supplier", event.target.value)}
                  />
                )}
              </Field>
            </FieldPair>
            {equipment.length ? (
              <Field label={c.equipment} optional>
                {(control) => (
                  <select
                    {...control}
                    value={form.equipmentId}
                    disabled={disabled}
                    onChange={(event) => set("equipmentId", event.target.value)}
                  >
                    <option value="">{c.none}</option>
                    {equipment.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            ) : null}
            <Field label={c.details} optional>
              {(control) => (
                <textarea
                  {...control}
                  rows={3}
                  value={form.details}
                  maxLength={2000}
                  disabled={disabled}
                  onChange={(event) => set("details", event.target.value)}
                />
              )}
            </Field>
            {item ? null : (
              <NewPhotos
                label={c.photos}
                photos={form.photos}
                most={newRecordPhotos}
                disabled={disabled}
                onChange={(photos) => set("photos", photos)}
                onPreparing={onPreparing}
              />
            )}
          </MoreFields>
        </>
      )}
    </FormDialog>
  );
}
