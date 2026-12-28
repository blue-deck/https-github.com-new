import type { Language } from "../../../../lib/languages";

/** What the captain reads when a checklist could not be saved or changed. */
const problems: Record<string, Record<Language, string>> = {
  assignee_left: {
    en: "This person is no longer on board.",
    tr: "Bu kişi artık yatta değil.",
  },
  open_limit: {
    en: "This yacht already has 250 open checklists. Finish or delete some first.",
    tr: "Bu yatta zaten 250 açık liste var. Önce bazılarını tamamlayın ya da silin.",
  },
  storage_limit: {
    en: "This yacht has reached 5,000 stored checklists. Please contact BlueDeck.",
    tr: "Bu yat, saklanabilecek 5.000 listeye ulaştı. Lütfen BlueDeck ile iletişime geçin.",
  },
  already_sent: {
    en: "This checklist was already sent before you changed it. You find it in the list.",
    tr: "Bu liste, siz değiştirmeden önce zaten gönderilmiş. Kontrol listelerinde bulabilirsiniz.",
  },
  already_repeating: {
    en: "This person already has a repeating checklist with this name. Give it another name.",
    tr: "Bu kişinin aynı adla tekrar eden bir listesi zaten var. Başka bir ad verin.",
  },
  not_open: {
    en: "This checklist is already completed.",
    tr: "Bu liste zaten tamamlanmış.",
  },
  repeating: {
    en: "The due date of a repeating checklist sets itself.",
    tr: "Tekrar eden listelerin son günü kendiliğinden belirlenir.",
  },
  not_completed: {
    en: "This checklist has not been completed yet.",
    tr: "Bu liste henüz tamamlanmadı.",
  },
  too_old: {
    en: "Checklists completed more than 30 days ago cannot be sent back.",
    tr: "30 günden önce tamamlanan listeler geri gönderilemez.",
  },
  invalid_tasks: {
    en: "Choose at least one task.",
    tr: "En az bir görev seçin.",
  },
  checklist_not_found: {
    en: "This checklist no longer exists.",
    tr: "Bu liste artık yok.",
  },
  rate_limited: {
    en: "Please wait a few minutes before trying again.",
    tr: "Tekrar denemeden önce birkaç dakika bekleyin.",
  },
  offline: {
    en: "BlueDeck could not be reached. Check your connection and try again.",
    tr: "BlueDeck’e ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.",
  },
};

export function checklistProblem(code: string, language: Language) {
  return (
    problems[code]?.[language] ||
    (language === "tr"
      ? "İşlem tamamlanamadı. Lütfen tekrar deneyin."
      : "This did not work. Please try again.")
  );
}
