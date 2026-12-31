"use client";

import { FileDown, Package, Plus, Share2, ShoppingCart } from "lucide-react";
import { useParams, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button, TextButton } from "../../../../components/ui/Button";
import { Card, CardFooter } from "../../../../components/ui/Card";
import { FilterChips } from "../../../../components/ui/FilterChips";
import { SearchInput, Segments } from "../../../../components/ui/Form";
import {
  ActionRow,
  Page,
  PageHeader,
  Stack,
} from "../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../components/ui/State";
import { useShareText } from "../../../../components/ui/useShareText";
import { useShowMore } from "../../../../components/ui/useShowMore";
import { notify } from "../../../../lib/feedback";
import { refreshMemberData, useMemberData } from "../../../../lib/memberApi";
import { offerReload } from "../../../../lib/missingPart";
import { hasWords } from "../../../../lib/searchText";
import { categoryLabels, quantityText } from "../../../../lib/stockTexts";
import { placeLabel } from "../../../../lib/yachtPlaces";
import {
  itemCategories,
  missingAmount,
  type ItemCategory,
  type StockItem,
  type YachtStock,
} from "../../../../lib/yachtStock";
import { YachtProblem } from "../YachtProblem";
import styles from "./inventory.module.css";
import { ItemDialog } from "./ItemDialog";
import { ItemWindow } from "./ItemWindow";
import { MissingRow, StockRow } from "./StockRow";

const copy = {
  en: {
    title: "Inventory",
    yacht: "Yacht",
    add: "Add item",
    filter: "Show",
    stock: "On board",
    missing: "To buy",
    all: "All",
    kinds: "Kinds of things",
    search: "Search",
    nothing: "Nothing matches your search.",
    emptyTitle: "What is on board?",
    emptyText:
      "Write down spare parts, supplies and whatever runs out. What falls below its minimum goes on the shopping list by itself.",
    fullTitle: "Nothing to buy",
    fullText:
      "What falls below its minimum stands here, and whatever you want to have bought.",
    share: "Share the list",
    copied: "Copied",
    listTitle: (yacht: string) => `Shopping list for ${yacht}`,
    pdf: "Save as a PDF",
    preparing: "Preparing…",
    pdfFailed: "The PDF could not be created. Please try again.",
  },
  tr: {
    title: "Envanter",
    yacht: "Yat",
    add: "Kalem ekle",
    filter: "Göster",
    stock: "Yatta olan",
    missing: "Alınacak",
    all: "Hepsi",
    kinds: "Türler",
    search: "Ara",
    nothing: "Aramanıza uyan kayıt yok.",
    emptyTitle: "Yatta neler var?",
    emptyText:
      "Yedek parçaları, malzemeleri ve bitebilecek her şeyi yazın. En az miktarın altına düşen, alınacaklar listesine kendiliğinden girer.",
    fullTitle: "Alınacak bir şey yok",
    fullText:
      "En az miktarın altına düşenler ve alınmasını istedikleriniz burada durur.",
    share: "Listeyi paylaş",
    copied: "Kopyalandı",
    listTitle: (yacht: string) => `${yacht} alınacaklar listesi`,
    pdf: "PDF olarak kaydet",
    preparing: "Hazırlanıyor…",
    pdfFailed: "PDF oluşturulamadı. Lütfen yeniden deneyin.",
  },
} as const;

const searchFrom = 8;

/** What there is on board, and what has to be bought. */
export function InventoryPage() {
  const yachtId = String(useParams()?.id || "");
  const view =
    useSearchParams().get("show") === "missing" ? "missing" : "stock";
  const { language } = useLanguage();
  const c = copy[language];
  const address = `/api/yachts/${yachtId}/inventory`;
  const { data, error, reload, change } = useMemberData<YachtStock>(address, {
    refreshSeconds: 120,
  });
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const base = `/yachts/${yachtId}/inventory`;
  const renew = () => refreshMemberData(`/api/yachts/${yachtId}`);

  if (!data) {
    return (
      <Page width="narrow" busy={!error}>
        {error ? (
          <YachtProblem error={error} onRetry={() => void reload()} />
        ) : (
          <>
            <PageHeader
              title={c.title}
              back={{ href: `/yachts/${yachtId}`, label: c.yacht }}
            />
            <Loading />
          </>
        )}
      </Page>
    );
  }

  const missing = data.items.filter((item) => missingAmount(item) > 0);
  const opened = data.items.find(({ id }) => id === openId);
  const addButton = (
    <Button tone="primary" icon={Plus} onClick={() => setAdding(true)}>
      {c.add}
    </Button>
  );
  /** Shows it at once; the answer of the server follows. */
  const show = (id: string, news: Partial<StockItem>) =>
    change((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.id === id ? { ...item, ...news } : item,
      ),
    }));

  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        back={{ href: `/yachts/${yachtId}`, label: data.yacht.name || c.yacht }}
        actions={data.items.length ? addButton : null}
      />
      {data.items.length ? (
        <Stack>
          <Segments
            label={c.filter}
            value={view}
            options={[
              { value: "stock", label: c.stock, count: data.items.length },
              { value: "missing", label: c.missing, count: missing.length },
            ]}
            onChange={(value) =>
              window.history.replaceState(
                null,
                "",
                value === "stock" ? base : `${base}?show=${value}`,
              )
            }
          />
          {view === "stock" ? (
            <Stock
              data={data}
              address={address}
              onOpen={setOpenId}
              onShow={show}
            />
          ) : (
            <ShoppingList
              yachtName={data.yacht.name}
              items={missing}
              address={address}
              onOpen={setOpenId}
              onChanged={renew}
            />
          )}
        </Stack>
      ) : (
        <EmptyState icon={Package} title={c.emptyTitle} action={addButton}>
          {c.emptyText}
        </EmptyState>
      )}
      {adding ? (
        <ItemDialog
          data={data}
          wanted={view === "missing"}
          onClose={() => setAdding(false)}
          onSaved={renew}
        />
      ) : null}
      {opened ? (
        <ItemWindow
          data={data}
          item={opened}
          onClose={() => setOpenId(null)}
          onChanged={renew}
        />
      ) : null}
    </Page>
  );
}

function Stock({
  data: { yacht, items },
  address,
  onOpen,
  onShow,
}: {
  data: YachtStock;
  address: string;
  onOpen: (id: string) => void;
  onShow: (id: string, news: Partial<StockItem>) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ItemCategory | null>(null);
  const used = itemCategories.filter((name) =>
    items.some((item) => item.category === name),
  );
  const found = items.filter(
    (item) =>
      (!category || item.category === category) &&
      hasWords(
        [
          item.name,
          item.partNumber,
          item.supplier,
          placeLabel(item.place, language),
          categoryLabels[item.category][language],
        ].join(" "),
        query,
      ),
  );
  const { shown, more } = useShowMore(found);
  return (
    <>
      {items.length > searchFrom || query ? (
        <SearchInput label={c.search} value={query} onChange={setQuery} />
      ) : null}
      {used.length > 1 ? (
        <FilterChips
          label={c.kinds}
          all={c.all}
          options={used.map((value) => ({
            value,
            label: categoryLabels[value][language],
          }))}
          value={category}
          onChange={setCategory}
        />
      ) : null}
      {found.length ? (
        <Card>
          <ul className={styles.stock}>
            {shown.map((item) => (
              <StockRow
                key={item.id}
                item={item}
                address={address}
                onOpen={() => onOpen(item.id)}
                onShow={(news) => onShow(item.id, news)}
              />
            ))}
          </ul>
          <CardFooter>
            {more}
            <StockPdf yachtName={yacht.name} items={found} />
          </CardFooter>
        </Card>
      ) : (
        <p>{c.nothing}</p>
      )}
    </>
  );
}

function ShoppingList({
  yachtName,
  items,
  address,
  onOpen,
  onChanged,
}: {
  yachtName: string;
  items: StockItem[];
  address: string;
  onOpen: (id: string) => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { copied, share } = useShareText();
  if (!items.length) {
    return (
      <EmptyState icon={ShoppingCart} title={c.fullTitle}>
        {c.fullText}
      </EmptyState>
    );
  }
  const text = [
    c.listTitle(yachtName),
    ...items.map((item) =>
      [
        `• ${item.name}: ${quantityText(missingAmount(item), item.unit, language)}`,
        item.partNumber,
        item.supplier,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
  ].join("\n");
  return (
    <Card>
      <ul className={styles.stock}>
        {items.map((item) => (
          <MissingRow
            key={item.id}
            item={item}
            address={address}
            onOpen={() => onOpen(item.id)}
            onChanged={onChanged}
          />
        ))}
      </ul>
      <CardFooter>
        <ActionRow>
          <TextButton
            icon={Share2}
            onClick={() => void share(c.listTitle(yachtName), text)}
          >
            {copied ? c.copied : c.share}
          </TextButton>
          <StockPdf yachtName={yachtName} items={items} missing />
        </ActionRow>
      </CardFooter>
    </Card>
  );
}

function StockPdf({
  yachtName,
  items,
  missing = false,
}: {
  yachtName: string;
  items: StockItem[];
  missing?: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [preparing, setPreparing] = useState(false);

  async function save() {
    setPreparing(true);
    try {
      const { downloadStockPdf } = await import("../../../../lib/stockPdf");
      await downloadStockPdf(yachtName, items, missing, language);
    } catch (error) {
      if (!offerReload(error)) notify.error(c.pdfFailed);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <TextButton
      icon={FileDown}
      disabled={preparing}
      onClick={() => void save()}
    >
      {preparing ? c.preparing : c.pdf}
    </TextButton>
  );
}
