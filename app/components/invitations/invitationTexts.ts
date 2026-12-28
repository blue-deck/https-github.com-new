import type { Language } from "../../lib/languages";

const problems: Record<string, Record<Language, string>> = {
  invitations_paused: {
    en: "Inviting crew is paused. Please contact BlueDeck.",
    tr: "Davet gönderimi durduruldu. Lütfen BlueDeck ile iletişime geçin.",
  },
  recently_declined: {
    en: "This person declined an invitation to this yacht within the last 7 days. You can invite them again later.",
    tr: "Bu kişi son 7 gün içinde bu yatın davetini reddetti. Daha sonra yeniden davet edebilirsiniz.",
  },
  blocked: {
    en: "You blocked this person. Remove the block in Settings first.",
    tr: "Bu kişiyi engellediniz. Önce Ayarlar’dan engeli kaldırın.",
  },
  crew_id_not_found: {
    en: "No crew profile has this Crew ID. Check it and try again.",
    tr: "Bu Crew ID’ye ait bir profil yok. Kontrol edip tekrar deneyin.",
  },
  already_invited: {
    en: "This person is already on board or has an invitation waiting.",
    tr: "Bu kişi zaten yatta ya da yanıt bekleyen bir daveti var.",
  },
  invitation_limit: {
    en: "You have sent many invitations today. Please try again tomorrow.",
    tr: "Bugün çok sayıda davet gönderdiniz. Lütfen yarın tekrar deneyin.",
  },
  too_many_waiting: {
    en: "50 invitations are waiting for an answer on this yacht. Cancel some of them first.",
    tr: "Bu yatta yanıt bekleyen 50 davet var. Önce bazılarını iptal edin.",
  },
  invitation_storage: {
    en: "This yacht has reached 200 stored invitations. Please contact BlueDeck.",
    tr: "Bu yat, saklanabilecek 200 davete ulaştı. Lütfen BlueDeck ile iletişime geçin.",
  },
  not_eligible: {
    en: "This person cannot be invited. Check the Crew ID or e-mail address.",
    tr: "Bu kişi davet edilemiyor. Crew ID’yi veya e-posta adresini kontrol edin.",
  },
  invalid_crew_id: {
    en: "This is not a valid Crew ID or e-mail address.",
    tr: "Bu geçerli bir Crew ID veya e-posta adresi değil.",
  },
  invalid_email: {
    en: "This is not a valid e-mail address.",
    tr: "Bu geçerli bir e-posta adresi değil.",
  },
  invitation_closed: {
    en: "This invitation has already been answered or cancelled.",
    tr: "Bu davet zaten yanıtlandı ya da iptal edildi.",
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

export function invitationProblem(code: string, language: Language) {
  return (
    problems[code]?.[language] ||
    (language === "tr"
      ? "Davet gönderilemedi. Lütfen tekrar deneyin."
      : "The invitation could not be sent. Please try again.")
  );
}
