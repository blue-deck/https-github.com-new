import type { LegalContent } from "../../components/LegalDocument";

// The app stores ask for a page that explains, without a login, how an account
// is deleted, what goes with it and what stays. Keep it in line with
// bluedeck_delete_account and with the Privacy Policy.
export const accountDeletionContent: Record<"en" | "tr", LegalContent> = {
  en: {
    title: "Delete your BlueDeck account",
    intro:
      "You can delete your account and your data yourself at any time. It takes a minute.",
    sections: [
      {
        id: "steps",
        title: "How to delete it",
        paragraphs: [],
        steps: [
          "Log in to BlueDeck and open Settings.",
          "Under “Your data”, choose “Delete my account”.",
          "Enter your password and confirm.",
        ],
        closing:
          "Do you want to keep a copy? Choose “Download my data” before you delete.",
        link: { href: "/settings", label: "Open settings" },
      },
      {
        id: "without-login",
        title: "If you cannot log in",
        paragraphs: [
          "Set a new password with “Forgot your password?” on the login page.",
          "If that does not work, write to info@bluedeck.app from the email address of your account and ask us to delete it. We do so within 30 days.",
        ],
      },
      {
        id: "deleted",
        title: "What is deleted",
        paragraphs: ["All of this is deleted at once and for good:"],
        bullets: [
          "Account: your name, email address, phone number and login.",
          "Profile: your CV, experience, references, documents and photos.",
          "On board: your invitations and your places on yachts.",
          "Yachts you manage: with everything recorded there, such as crew lists, defects and work, maintenance, the logbook, checklists and documents.",
          "Your hours of work and rest on every yacht. Save the PDFs before if you or the yacht still need them.",
          "Messages: your conversations with other members and what you wrote to BlueDeck.",
        ],
        closing: "The files of photos and documents follow within minutes.",
      },
      {
        id: "stays",
        title: "What stays",
        paragraphs: ["Nothing of this shows who you were:"],
        bullets: [
          "Tasks you finished: they stay in the checklists of the yacht, without your name.",
          "What you wrote and photographed in the records of a yacht that belongs to somebody else: it stays there, without your name.",
          "Reports you sent: they stay until they are done, without your name and your messages.",
          "The number of the deleted account: for 90 days, so that a restored backup cannot bring it back.",
        ],
        closing: "Copies in backups disappear after 30 days at most.",
        link: { href: "/privacy", label: "Privacy Policy" },
      },
    ],
  },
  tr: {
    title: "BlueDeck hesabınızı silin",
    intro:
      "Hesabınızı ve verilerinizi istediğiniz an kendiniz silebilirsiniz. Bir dakika sürer.",
    sections: [
      {
        id: "steps",
        title: "Nasıl silinir?",
        paragraphs: [],
        steps: [
          "BlueDeck’e giriş yapın ve Ayarlar’ı açın.",
          "“Verileriniz” bölümünde “Hesabımı sil”i seçin.",
          "Şifrenizi girip onaylayın.",
        ],
        closing:
          "Bir kopya saklamak ister misiniz? Silmeden önce “Verilerimi indir”i seçin.",
        link: { href: "/settings", label: "Ayarları aç" },
      },
      {
        id: "without-login",
        title: "Giriş yapamıyorsanız",
        paragraphs: [
          "Giriş sayfasındaki “Şifrenizi unuttunuz mu?” bağlantısıyla yeni bir şifre belirleyin.",
          "Bu da olmazsa hesabınızın e-posta adresinden info@bluedeck.app adresine yazıp silinmesini isteyin. Hesabı en geç 30 gün içinde sileriz.",
        ],
      },
      {
        id: "deleted",
        title: "Neler silinir?",
        paragraphs: ["Bunların tamamı hemen ve kalıcı olarak silinir:"],
        bullets: [
          "Hesap: adınız, e-posta adresiniz, telefon numaranız ve giriş bilgileriniz.",
          "Profil: CV’niz, deneyiminiz, referanslarınız, belgeleriniz ve fotoğraflarınız.",
          "Yattaki yeriniz: davetleriniz ve yatlardaki görevleriniz.",
          "Yönettiğiniz yatlar: ekip listeleri, arızalar ve işler, bakım, seyir defteri, kontrol listeleri ve belgeler gibi içindeki bütün kayıtlarla.",
          "Bütün yatlardaki çalışma ve dinlenme saatleriniz. Size ya da yata hâlâ gerekliyse PDF’leri önceden kaydedin.",
          "Mesajlar: diğer üyelerle yazışmalarınız ve BlueDeck’e yazdıklarınız.",
        ],
        closing: "Fotoğraf ve belge dosyaları da birkaç dakika içinde silinir.",
      },
      {
        id: "stays",
        title: "Neler kalır?",
        paragraphs: ["Bunların hiçbiri kim olduğunuzu göstermez:"],
        bullets: [
          "Tamamladığınız görevler: yatın kontrol listelerinde adınız olmadan kalır.",
          "Başkasına ait bir yatın kayıtlarında yazdıklarınız ve fotoğraflarınız: orada adınız olmadan kalır.",
          "Gönderdiğiniz şikâyetler: işlemi bitene kadar adınız ve mesajlarınız olmadan kalır.",
          "Silinen hesabın numarası: geri yüklenen bir yedek hesabı geri getirmesin diye 90 gün tutulur.",
        ],
        closing: "Yedeklerdeki kopyalar en geç 30 gün sonra kaybolur.",
        link: { href: "/privacy", label: "Gizlilik Politikası" },
      },
    ],
  },
};
