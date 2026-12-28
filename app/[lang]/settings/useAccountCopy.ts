"use client";

import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { memberApi, memberApiMessage } from "../../lib/memberApi";
import { offerReload } from "../../lib/missingPart";
import { saveFile } from "../../lib/saveFile";

export type AccountCopyState =
  | { step: "idle" }
  | { step: "collecting"; done: number; total: number }
  | { step: "ready"; archive: Blob; fileName: string; missing: number }
  | { step: "failed"; message: string };

/**
 * Collects everything BlueDeck holds about the member into one file. It goes
 * on while the window is closed; the page only has to stay open.
 */
export function useAccountCopy() {
  const { language } = useLanguage();
  const [state, setState] = useState<AccountCopyState>({ step: "idle" });

  async function start() {
    if (state.step === "collecting") return;
    setState({ step: "collecting", done: 0, total: 0 });
    try {
      const data = await memberApi<Record<string, unknown>>(
        "/api/account/export",
        { seconds: 70 },
      );
      // Few people ever need it, so the page does not carry it along.
      const { packAccountCopy } = await import("./accountCopy");
      const packed = await packAccountCopy(data, language, (done, total) =>
        setState({ step: "collecting", done, total }),
      );
      setState({ step: "ready", ...packed });
    } catch (error) {
      if (offerReload(error)) setState({ step: "idle" });
      else setState({ step: "failed", message: memberApiMessage(error) });
    }
  }

  /** Hands the file over. The next copy is collected afresh. */
  async function save() {
    if (state.step !== "ready") return false;
    const taken = await saveFile(state.archive, state.fileName);
    if (taken) setState({ step: "idle" });
    return taken;
  }

  return { state, start, save };
}
