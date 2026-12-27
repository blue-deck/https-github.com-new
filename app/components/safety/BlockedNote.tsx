"use client";

import type { ReactNode } from "react";
import { useLanguage } from "../LanguageProvider";
import { Button } from "../ui/Button";
import { Note } from "../ui/State";
import { useBlocking } from "./useBlocking";

/** Stands where something is closed by an own block, with the way back. */
export function BlockedNote({
  blockId,
  children,
}: {
  blockId: string;
  children: ReactNode;
}) {
  const { language } = useLanguage();
  const { busy, unblock } = useBlocking();
  return (
    <Note
      tone="neutral"
      actions={
        <Button
          size="small"
          pending={busy}
          onClick={() => void unblock(blockId)}
        >
          {language === "tr" ? "Engeli kaldır" : "Remove block"}
        </Button>
      }
    >
      {children}
    </Note>
  );
}
