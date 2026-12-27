"use client";

import {
  useEffect,
  useId,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";

/**
 * How a text field with a list of suggestions behaves: arrow keys, Enter, Esc
 * and what a screen reader is told. How it looks is up to the caller.
 */
export function useCombobox({
  count,
  firstIsActive = false,
  onSelect,
  onClose,
}: {
  /** How many suggestions there are at the moment. */
  count: number;
  /** Enter takes the first suggestion without pressing an arrow key. */
  firstIsActive?: boolean;
  onSelect: (index: number) => void;
  onClose?: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [moved, setMoved] = useState(-1);
  const active =
    moved >= 0 && moved < count ? moved : firstIsActive && count ? 0 : -1;
  const showing = open && count > 0;

  useEffect(() => {
    if (!showing || moved < 0) return;
    document
      .getElementById(`${id}-${moved}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [id, moved, showing]);

  /** Shows the suggestions, starting from the top again. */
  function show() {
    setOpen(true);
    setMoved(-1);
  }

  function close() {
    if (!open) return;
    setOpen(false);
    setMoved(-1);
    onClose?.();
  }

  function select(index: number) {
    onSelect(index);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      // The first Esc closes the list, not the window around it.
      if (open) event.preventDefault();
      close();
    } else if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      count > 0
    ) {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const start = active < 0 && step < 0 ? 0 : active;
      setMoved(open ? (start + step + count) % count : Math.max(active, 0));
      setOpen(true);
    } else if (event.key === "Enter" && showing && active >= 0) {
      event.preventDefault();
      select(active);
    }
  }

  return {
    open,
    active,
    show,
    close,
    area: {
      onBlur(event: FocusEvent<HTMLDivElement>) {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      },
    },
    input: {
      role: "combobox" as const,
      autoComplete: "off",
      "aria-autocomplete": "list" as const,
      "aria-expanded": showing,
      "aria-controls": showing ? `${id}-list` : undefined,
      "aria-activedescendant":
        showing && active >= 0 ? `${id}-${active}` : undefined,
      onKeyDown,
    },
    list: { id: `${id}-list`, role: "listbox" as const },
    option: (index: number) => ({
      id: `${id}-${index}`,
      role: "option" as const,
      "aria-selected": index === active,
      // The text field keeps the focus while somebody chooses.
      onMouseDown: (event: MouseEvent) => event.preventDefault(),
      onMouseMove: () => setMoved(index),
      onClick: () => select(index),
    }),
  };
}
