import type { ConfirmationRequest } from "./feedback";
import type { Language } from "./languages";

/** Asked before something is lost that somebody typed and did not save. */
export const leaveQuestion: Record<Language, ConfirmationRequest> = {
  en: {
    title: "Leave without saving?",
    message: "What you typed here will be lost.",
    confirmLabel: "Leave",
    cancelLabel: "Stay here",
  },
  tr: {
    title: "Kaydetmeden çıkılsın mı?",
    message: "Burada yazdıklarınız kaybolacak.",
    confirmLabel: "Çık",
    cancelLabel: "Burada kal",
  },
};
