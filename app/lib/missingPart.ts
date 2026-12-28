import { confirmAction } from "./feedback";
import { readLanguage } from "./languageStore";

const question = {
  en: {
    title: "The page needs to be reloaded",
    message:
      "BlueDeck may have been renewed while this page was open. Reload the page and try again.",
    confirmLabel: "Reload the page",
  },
  tr: {
    title: "Sayfanın yenilenmesi gerekiyor",
    message:
      "Bu sayfa açıkken BlueDeck yenilenmiş olabilir. Sayfayı yenileyip yeniden deneyin.",
    confirmLabel: "Sayfayı yenile",
  },
};

/** Whether something failed because a part of the program did not arrive. */
export function isMissingPart(error: unknown) {
  return error instanceof Error && error.name === "ChunkLoadError";
}

/**
 * Some parts of the program are loaded only when they are needed. Once
 * BlueDeck was renewed the old part is gone, and a browser asks for it only
 * once, so just a new page helps. True when that is offered.
 */
export function offerReload(error: unknown) {
  if (!isMissingPart(error) || !navigator.onLine) return false;
  void confirmAction({ ...question[readLanguage()], tone: "default" }).then(
    (wanted) => {
      if (wanted) window.location.reload();
    },
  );
  return true;
}
