"use client";

import { Check, Minus, Package, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button } from "../../../../components/ui/Button";
import { Pill } from "../../../../components/ui/Card";
import { Photo } from "../../../../components/ui/Photo";
import uiStyles from "../../../../components/ui/ui.module.css";
import { formatShortDay } from "../../../../lib/dates";
import { expiryState } from "../../../../lib/expiryAlerts";
import { failureText } from "../../../../lib/failureText";
import { notify } from "../../../../lib/feedback";
import { memberApi } from "../../../../lib/memberApi";
import { formatNumber } from "../../../../lib/numbers";
import { quantityText, unitLabel } from "../../../../lib/stockTexts";
import { placeLabel } from "../../../../lib/yachtPlaces";
import {
  missingAmount,
  stepOf,
  type StockItem,
} from "../../../../lib/yachtStock";
import { BoughtDialog } from "./BoughtDialog";
import styles from "./inventory.module.css";

const copy = {
  en: {
    less: (name: string) => `Take ${name}`,
    more: (name: string) => `Add ${name}`,
    expired: (day: string) => `Expired · ${day}`,
    missing: (much: string) => `${much} missing`,
    bought: "Bought",
  },
  tr: {
    less: (name: string) => `${name}: bir tane al`,
    more: (name: string) => `${name}: bir tane ekle`,
    expired: (day: string) => `Süresi doldu · ${day}`,
    missing: (much: string) => `${much} eksik`,
    bought: "Alındı",
  },
} as const;

/** One thing in stock, with − and + for what is taken and added. */
export function StockRow({
  item,
  address,
  onOpen,
  onShow,
}: {
  item: StockItem;
  address: string;
  onOpen: () => void;
  /** What changed, to be shown at once. */
  onShow: (news: Partial<StockItem>) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { quantity, waiting, step } = useSteps(item, address, onShow);
  const state = expiryState(item.expiresOn);
  const day = formatShortDay(item.expiresOn, language);
  const missing = missingAmount({ ...item, quantity });
  return (
    <li className={styles.item}>
      <ItemButton
        item={item}
        onOpen={onOpen}
        pills={
          <>
            {state === "none" ? null : (
              <Pill tone={state === "expired" ? "danger" : "warning"}>
                {state === "expired" ? c.expired(day) : day}
              </Pill>
            )}
            {missing ? (
              <Pill tone="warning">
                {c.missing(quantityText(missing, item.unit, language))}
              </Pill>
            ) : null}
          </>
        }
      />
      <div className={styles.steps}>
        <button
          type="button"
          aria-label={c.less(item.name)}
          disabled={quantity <= 0}
          onClick={() => step(-1)}
        >
          <Minus aria-hidden />
        </button>
        <output data-waiting={waiting || undefined}>
          <strong>{formatNumber(quantity, language, 2)}</strong>
          <span>{unitLabel(item.unit, language, quantity)}</span>
        </output>
        <button
          type="button"
          aria-label={c.more(item.name)}
          onClick={() => step(1)}
        >
          <Plus aria-hidden />
        </button>
      </div>
    </li>
  );
}

/** One thing that has to be bought, and the button for when it was. */
export function MissingRow({
  item,
  address,
  onOpen,
  onChanged,
}: {
  item: StockItem;
  address: string;
  onOpen: () => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [buying, setBuying] = useState(false);
  return (
    <li className={styles.item}>
      <ItemButton
        item={item}
        onOpen={onOpen}
        pills={
          <Pill tone="warning">
            {quantityText(missingAmount(item), item.unit, language)}
          </Pill>
        }
      />
      <Button icon={Check} onClick={() => setBuying(true)}>
        {c.bought}
      </Button>
      {buying ? (
        <BoughtDialog
          item={item}
          address={address}
          onClose={() => setBuying(false)}
          onSaved={onChanged}
        />
      ) : null}
    </li>
  );
}

function ItemButton({
  item,
  pills,
  onOpen,
}: {
  item: StockItem;
  pills: React.ReactNode;
  onOpen: () => void;
}) {
  const { language } = useLanguage();
  return (
    <button type="button" className={styles.about} onClick={onOpen}>
      <span className={uiStyles.rowLeading} aria-hidden>
        <Photo link={item.photo} lazy>
          <Package size={20} strokeWidth={1.8} />
        </Photo>
      </span>
      <span className={styles.words}>
        <strong>{item.name}</strong>
        <small>
          {[placeLabel(item.place, language), item.partNumber, item.supplier]
            .filter(Boolean)
            .join(" · ")}
        </small>
        <span className={styles.pills}>{pills}</span>
      </span>
    </button>
  );
}

/** So long after the last tap everything goes to the server as one change. */
const pause = 900;

/**
 * Counts the taps on − and +. The page shows them at once; they are sent
 * together, also when somebody leaves the page right after the last one.
 */
function useSteps(
  item: StockItem,
  address: string,
  onShow: (news: Partial<StockItem>) => void,
) {
  const { language } = useLanguage();
  const [delta, setDelta] = useState(0);
  const pending = useRef({ delta: 0, timer: 0, send: () => {} });

  async function send(amount: number) {
    try {
      const { quantity, toBuy } = await memberApi<{
        quantity: number;
        toBuy: number;
      }>(`${address}/${item.id}`, {
        method: "POST",
        body: {
          id: crypto.randomUUID(),
          kind: amount < 0 ? "used" : "added",
          amount: Math.abs(amount),
        },
      });
      onShow({ quantity, toBuy });
    } catch (error) {
      notify.error(failureText(error, language));
    }
    // What was tapped meanwhile is still on its way.
    setDelta((current) => round(current - amount));
  }

  function step(direction: -1 | 1) {
    const change = direction * stepOf(item.unit);
    const next = Math.max(-item.quantity, round(delta + change));
    setDelta(next);
    const { current } = pending;
    current.delta = round(current.delta + (next - delta));
    current.send = () => {
      window.clearTimeout(current.timer);
      const amount = current.delta;
      current.delta = 0;
      if (amount) void send(amount);
    };
    window.clearTimeout(current.timer);
    current.timer = window.setTimeout(current.send, pause);
  }

  useEffect(() => {
    const { current } = pending;
    return () => current.send();
  }, []);

  return {
    quantity: round(Math.max(0, item.quantity + delta)),
    waiting: delta !== 0,
    step,
  };
}

const round = (value: number) => Math.round(value * 100) / 100;
