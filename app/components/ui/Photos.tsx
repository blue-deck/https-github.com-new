"use client";

import { ChevronLeft, ChevronRight, ImageOff, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useLanguage } from "../LanguageProvider";
import { IconButton } from "./Button";
import { Dialog } from "./Dialog";
import { Photo } from "./Photo";
import styles from "./Photos.module.css";

const copy = {
  en: {
    photos: "Photos",
    photo: (number: number, total: number) => `Photo ${number} of ${total}`,
    open: (number: number, total: number) => `Open photo ${number} of ${total}`,
    before: "Previous photo",
    next: "Next photo",
    remove: "Delete photo",
  },
  tr: {
    photos: "Fotoğraflar",
    photo: (number: number, total: number) => `Fotoğraf ${number} / ${total}`,
    open: (number: number, total: number) =>
      `Fotoğrafı aç: ${number} / ${total}`,
    before: "Önceki fotoğraf",
    next: "Sonraki fotoğraf",
    remove: "Fotoğrafı sil",
  },
};

export type ViewedPhoto = {
  link: string;
  /** What it shows, when it has a name of its own. */
  label?: string;
  /** For a photo that this member may delete. */
  onDelete?: () => void;
};

/**
 * Photos one after the other over the whole screen, beginning with `first`.
 * A finger moves on to the next one, and so do the buttons and arrow keys.
 */
export function PhotoViewer({
  photos,
  first = 0,
  onClose,
}: {
  photos: ViewedPhoto[];
  first?: number;
  onClose: () => void;
}) {
  const c = copy[useLanguage().language];
  const strip = useRef<HTMLDivElement>(null);
  /** Where a button leads, while the strip is still on its way there. */
  const goal = useRef<number | null>(null);
  const [at, setAt] = useState(first);
  const total = photos.length;
  const onDelete = photos[at]?.onDelete;

  // The window of this component stands by now, so the strip has its width.
  useEffect(() => {
    const { current } = strip;
    current?.scrollTo({
      left: first * current.clientWidth,
      behavior: "instant",
    });
  }, [first]);

  function move(steps: number) {
    const { current } = strip;
    const next = (goal.current ?? at) + steps;
    if (!current || next < 0 || next >= total) return;
    goal.current = next;
    current.scrollTo({ left: next * current.clientWidth });
  }

  function onKeyDown(event: KeyboardEvent) {
    const steps = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!steps) return;
    event.preventDefault();
    move(steps);
  }

  const onHand = () => {
    goal.current = null;
  };

  return (
    <Dialog
      size="photos"
      title={photos[at]?.label || c.photos}
      onClose={onClose}
    >
      <div className={styles.viewer} onKeyDown={onKeyDown}>
        <div
          ref={strip}
          className={styles.strip}
          tabIndex={0}
          data-autofocus
          onPointerDown={onHand}
          onWheel={onHand}
          onScroll={({ currentTarget: { scrollLeft, clientWidth } }) => {
            const shown = Math.round(scrollLeft / clientWidth);
            if (shown === goal.current) goal.current = null;
            if (shown >= 0 && shown < total) setAt(shown);
          }}
        >
          {photos.map(({ link, label }, index) => (
            <div key={`${index}-${link}`} className={styles.slide}>
              <Photo
                link={link}
                size="large"
                alt={label || c.photo(index + 1, total)}
                lazy
              >
                <ImageOff aria-hidden />
              </Photo>
            </div>
          ))}
        </div>
        {total > 1 || onDelete ? (
          <div className={styles.controls}>
            {total > 1 ? (
              <>
                <IconButton
                  icon={ChevronLeft}
                  label={c.before}
                  disabled={at === 0}
                  onClick={() => move(-1)}
                />
                <span aria-live="polite">
                  {at + 1} / {total}
                </span>
                <IconButton
                  icon={ChevronRight}
                  label={c.next}
                  disabled={at === total - 1}
                  onClick={() => move(1)}
                />
              </>
            ) : null}
            {onDelete ? (
              <IconButton icon={Trash2} label={c.remove} onClick={onDelete} />
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

/** Small photos side by side; a tap shows them large, one after the other. */
export function PhotoGrid({ links }: { links: string[] }) {
  const c = copy[useLanguage().language];
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className={styles.grid}>
        {links.map((link, index) => (
          <li key={`${index}-${link}`}>
            <button
              type="button"
              className={styles.photo}
              aria-label={c.open(index + 1, links.length)}
              aria-haspopup="dialog"
              onClick={() => setOpen(index)}
            >
              <Photo link={link} size="medium" lazy>
                <ImageOff aria-hidden />
              </Photo>
            </button>
          </li>
        ))}
      </ul>
      {open !== null ? (
        <PhotoViewer
          photos={links.map((link) => ({ link }))}
          first={open}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
