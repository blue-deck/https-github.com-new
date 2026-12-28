import type { Question } from "../../components/site/blocks";
import type { Language } from "../../lib/languages";

export type SupportTopic = {
  id: string;
  title: string;
  questions: Question[];
};

// Short answers to what people ask most. They name buttons and pages: when one
// of those is renamed, its answer changes with it.
export const supportTopics: Record<Language, SupportTopic[]> = {
  en: [
    {
      id: "account",
      title: "Your account",
      questions: [
        {
          question: "I forgot my password",
          answer:
            "Enter your e-mail address and we send you a link to set a new one. If nothing arrives within a few minutes, check your spam folder.",
          link: { href: "/forgot-password", label: "Set a new password" },
        },
        {
          question: "The confirmation e-mail did not arrive",
          answer:
            "Check your spam folder first. If it is not there either, log in with your e-mail address and password: we then offer to send you a new link.",
          link: { href: "/login", label: "Log in" },
        },
        {
          question: "How do I change my name, e-mail address or account type?",
          answer:
            "Open Settings and tap the line you want to change. A new e-mail address is confirmed with the links we send to your old and your new address.",
          link: { href: "/settings", label: "Open settings" },
        },
        {
          question: "How do I download my data or delete my account?",
          answer:
            "You can do both yourself in Settings, under “Your data”. Deleting is final, so read first what goes and what stays.",
          link: { href: "/account-deletion", label: "What is deleted?" },
        },
      ],
    },
    {
      id: "work",
      title: "Finding work",
      questions: [
        {
          question: "How do I apply for a job?",
          answer:
            "Log in with a crew or captain account, fill in your profile, open the job and choose “Apply”. Your CV is made from your profile, so there is no file to send.",
          link: { href: "/jobs", label: "See jobs" },
        },
        {
          question: "How do I apply as a couple or team?",
          answer:
            "Open Couple or team on your dashboard and add the other person with their Crew ID. Once they accept, you can choose “Together” on job posts that welcome couples and teams.",
          link: { href: "/portal/team", label: "Couple or team" },
        },
        {
          question: "Where do I see what happened to my application?",
          answer:
            "Under My applications. The status changes there as soon as the employer decides, and you can withdraw an application there.",
          link: { href: "/portal/applications", label: "My applications" },
        },
        {
          question: "Why am I not shown in Find Crew?",
          answer:
            "Your e-mail address must be confirmed and your availability must not be “Not available”. You change your availability in My Profile.",
          link: { href: "/profile", label: "Open my profile" },
        },
      ],
    },
    {
      id: "yachts",
      title: "Yachts, crew and job posts",
      questions: [
        {
          question: "How do I add my yacht?",
          answer:
            "With a captain, owner or management account, open My yachts and choose “Add yacht”.",
          link: { href: "/yachts", label: "My yachts" },
        },
        {
          question: "How do I invite my crew?",
          answer:
            "Open Crew on the page of your yacht and choose “Invite crew”. You need the Crew ID or the e-mail address of the person, who can accept for 14 days.",
          link: { href: "/yachts", label: "My yachts" },
        },
        {
          question: "My invitation link does not work",
          answer:
            "Log in with the account the invitation was sent to. If more than 14 days have passed, ask the captain to send it again.",
        },
        {
          question: "How do I post a job?",
          answer:
            "With a captain, owner or management account, open My job posts and choose “Post a job”. The post stays online for one month.",
          link: { href: "/hiring", label: "My job posts" },
        },
      ],
    },
    {
      id: "safety",
      title: "Privacy and safety",
      questions: [
        {
          question: "Who can see my CV?",
          answer:
            "Only you, the employers you apply to and the BlueDeck administrators. Find Crew shows a shortened name and never your phone number or e-mail address.",
          link: { href: "/privacy#visibility", label: "Who sees what" },
        },
        {
          question: "A job post or a person does not seem right",
          answer:
            "Do not send money, bank details or a photo of your passport. Choose “Report” below the job post, the profile or in the conversation, and we look into it.",
          link: { href: "#write", label: "Write to us" },
        },
        {
          question: "Whom can I write to?",
          answer:
            "People who applied to you, the captain who invited you and everybody on your yacht. You find the message button in the application, the invitation and on the page of the yacht.",
          link: { href: "/messages", label: "Open messages" },
        },
        {
          question: "How do I block somebody?",
          answer:
            "Choose “Block” on the profile, in the application or in the conversation. You can remove the block in Settings, under “Blocked people”.",
          link: { href: "/settings", label: "Open settings" },
        },
        {
          question: "Somebody else may be using my account",
          answer:
            "Change your password in Settings. That logs out all your other devices. Then write to us.",
          link: { href: "/settings", label: "Open settings" },
        },
      ],
    },
  ],
  tr: [
    {
      id: "account",
      title: "Hesabınız",
      questions: [
        {
          question: "Şifremi unuttum",
          answer:
            "E-posta adresinizi yazın, yeni şifre belirlemeniz için bir bağlantı gönderelim. Birkaç dakika içinde gelmezse istenmeyen posta klasörüne bakın.",
          link: { href: "/forgot-password", label: "Yeni şifre belirle" },
        },
        {
          question: "Onay e-postası gelmedi",
          answer:
            "Önce istenmeyen posta klasörüne bakın. Orada da yoksa e-posta adresiniz ve şifrenizle giriş yapmayı deneyin; size yeni bağlantı göndermeyi öneririz.",
          link: { href: "/login", label: "Giriş yap" },
        },
        {
          question:
            "Adımı, e-posta adresimi veya hesap türümü nasıl değiştiririm?",
          answer:
            "Ayarlar’ı açın ve değiştirmek istediğiniz satıra dokunun. Yeni e-posta adresi, eski ve yeni adresinize gönderdiğimiz bağlantılarla onaylanır.",
          link: { href: "/settings", label: "Ayarları aç" },
        },
        {
          question: "Verilerimi nasıl indirir, hesabımı nasıl silerim?",
          answer:
            "İkisini de Ayarlar’daki “Verileriniz” bölümünden kendiniz yapabilirsiniz. Silme işlemi geri alınamaz; önce nelerin silindiğini ve nelerin kaldığını okuyun.",
          link: { href: "/account-deletion", label: "Neler silinir?" },
        },
      ],
    },
    {
      id: "work",
      title: "İş arayanlar",
      questions: [
        {
          question: "Bir ilana nasıl başvururum?",
          answer:
            "Mürettebat veya kaptan hesabınızla giriş yapın, profilinizi doldurun, ilanı açıp “Başvur”a dokunun. CV’niz profilinizden hazırlanır; dosya göndermeniz gerekmez.",
          link: { href: "/jobs", label: "İlanlara bak" },
        },
        {
          question: "Çift veya ekip olarak nasıl başvururum?",
          answer:
            "Panelinizden Çift veya ekip’i açıp diğer kişiyi Crew ID’siyle ekleyin. Kabul ettiğinde, çift ve ekip kabul eden ilanlarda “Birlikte” seçeneğini kullanabilirsiniz.",
          link: { href: "/portal/team", label: "Çift veya ekip" },
        },
        {
          question: "Başvurumun sonucunu nereden görürüm?",
          answer:
            "Başvurularım sayfasından. İşveren karar verdiğinde durum orada değişir. Başvurunuzu oradan geri de çekebilirsiniz.",
          link: { href: "/portal/applications", label: "Başvurularım" },
        },
        {
          question: "Mürettebat Bul’da neden görünmüyorum?",
          answer:
            "E-posta adresiniz onaylı olmalı ve müsaitlik durumunuz “Müsait değil” olmamalı. Müsaitlik durumunuzu Profilim sayfasından değiştirirsiniz.",
          link: { href: "/profile", label: "Profilimi aç" },
        },
      ],
    },
    {
      id: "yachts",
      title: "Yatlar, ekip ve ilanlar",
      questions: [
        {
          question: "Yatımı nasıl eklerim?",
          answer:
            "Kaptan, yat sahibi veya yat yönetimi hesabıyla Yatlarım sayfasını açın ve “Yat ekle”ye dokunun.",
          link: { href: "/yachts", label: "Yatlarım" },
        },
        {
          question: "Ekibimi nasıl davet ederim?",
          answer:
            "Yatınızın sayfasında Mürettebat’ı açıp “Davet et”e dokunun. Kişinin Crew ID’si veya e-posta adresi yeterlidir; daveti 14 gün içinde kabul edebilir.",
          link: { href: "/yachts", label: "Yatlarım" },
        },
        {
          question: "Davet bağlantım çalışmıyor",
          answer:
            "Davetin gönderildiği hesapla giriş yapın. 14 günden uzun süre geçtiyse kaptandan daveti yeniden göndermesini isteyin.",
        },
        {
          question: "Nasıl ilan veririm?",
          answer:
            "Kaptan, yat sahibi veya yat yönetimi hesabıyla İlanlarım sayfasını açın ve “İlan ver”e dokunun. İlan bir ay yayında kalır.",
          link: { href: "/hiring", label: "İlanlarım" },
        },
      ],
    },
    {
      id: "safety",
      title: "Gizlilik ve güvenlik",
      questions: [
        {
          question: "CV’mi kimler görebilir?",
          answer:
            "Yalnızca siz, başvurduğunuz işverenler ve BlueDeck yöneticileri. Mürettebat Bul’da adınız kısaltılır; telefonunuz ve e-posta adresiniz hiçbir zaman gösterilmez.",
          link: { href: "/privacy#visibility", label: "Kim neyi görür?" },
        },
        {
          question: "Bir ilan veya kişi bana güven vermiyor",
          answer:
            "Para, banka bilgisi veya pasaport fotoğrafı göndermeyin. İlanın veya profilin altındaki ya da yazışmadaki “Şikâyet et” ile bize bildirin, inceleyelim.",
          link: { href: "#write", label: "Bize yazın" },
        },
        {
          question: "Kimlere mesaj yazabilirim?",
          answer:
            "Size başvuranlara, sizi davet eden kaptana ve yatınızdaki kişilere. Mesaj düğmesi başvuruda, davette ve yatın sayfasında bulunur.",
          link: { href: "/messages", label: "Mesajları aç" },
        },
        {
          question: "Birini nasıl engellerim?",
          answer:
            "Profilde, başvuruda veya yazışmada “Engelle”yi seçin. Engeli Ayarlar’daki “Engellediğiniz kişiler” bölümünden kaldırabilirsiniz.",
          link: { href: "/settings", label: "Ayarları aç" },
        },
        {
          question: "Hesabımı başkası kullanıyor olabilir",
          answer:
            "Ayarlar’dan şifrenizi değiştirin; diğer tüm cihazlarınızdan çıkış yapılır. Sonra bize yazın.",
          link: { href: "/settings", label: "Ayarları aç" },
        },
      ],
    },
  ],
};
