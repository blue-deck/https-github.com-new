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
            "Enter your email address and we send you a link to set a new one. If nothing arrives within a few minutes, check your spam folder.",
          link: { href: "/forgot-password", label: "Set a new password" },
        },
        {
          question: "The confirmation email did not arrive",
          answer:
            "Check your spam folder first. If it is not there either, log in with your email address and password: we then offer to send you a new link.",
          link: { href: "/login", label: "Log in" },
        },
        {
          question: "How do I change my name, email address or account type?",
          answer:
            "Open Settings and tap the line you want to change. A new email address is confirmed with the links we send to your old and your new address.",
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
      id: "crew",
      title: "Crew on board",
      questions: [
        {
          question: "How do I join my yacht?",
          answer:
            "Give the captain your Crew ID or your email address. The invitation then appears on your dashboard. Once you accept it, the yacht stands under My yachts.",
          link: { href: "/yachts", label: "My yachts" },
        },
        {
          question: "Where do I find my tasks?",
          answer:
            "Under My tasks. Open the checklist, tick off what is done and add photos if you like. Then choose “Complete checklist”, and the captain sees it.",
          link: { href: "/crew/tasks", label: "My tasks" },
        },
        {
          question: "How do I keep an eye on my certificates?",
          answer:
            "Add them to your profile with the file and the expiry date. BlueDeck tells you before one of them expires.",
          link: { href: "/profile", label: "My profile" },
        },
        {
          question: "How do I make my CV?",
          answer:
            "It comes from your profile. Open My CV, choose the language and save it as a PDF. You decide who gets it.",
          link: { href: "/profile/cv", label: "My CV" },
        },
      ],
    },
    {
      id: "yachts",
      title: "Yachts and crew",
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
            "Open Crew on the page of your yacht and choose “Invite crew”. You need the Crew ID or the email address of the person, who can accept for 14 days.",
          link: { href: "/yachts", label: "My yachts" },
        },
        {
          question: "How do we report a defect?",
          answer:
            "Open the yacht and choose “Report a defect”. Take a photo and say in a few words what is wrong. Everybody on board can do that, and everybody sees who takes care of it.",
          link: { href: "/yachts", label: "My yachts" },
        },
        {
          question: "How do I plan the maintenance?",
          answer:
            "Open Maintenance on the page of your yacht and add your equipment. For engines, generators and safety equipment there are ready-made plans; compare them with the maker’s manual. Enter the running hours now and then, and BlueDeck tells you what is due.",
          link: { href: "/yachts", label: "My yachts" },
        },
        {
          question: "How do I count my hours of rest?",
          answer:
            "Open Hours of rest on the page of the yacht, choose the day and enter when you worked. BlueDeck counts the rest and marks what is below the limit. At the end of the month you and the captain agree to it and save the page as a PDF.",
          link: { href: "/yachts", label: "My yachts" },
        },
        {
          question: "How do I report to the owner?",
          answer:
            "Open Monthly report on the page of your yacht and choose the month. You get one PDF with the work, maintenance, voyages and expenses. Only the captain’s account can do that.",
          link: { href: "/yachts", label: "My yachts" },
        },
        {
          question: "My invitation link does not work",
          answer:
            "Log in with the account the invitation was sent to. If more than 14 days have passed, ask the captain to send it again.",
        },
        {
          question: "How do I share a document with my crew?",
          answer:
            "Open Documents on the page of your yacht, open the document and switch on “Show to the crew”. Everything else stays with you.",
          link: { href: "/yachts", label: "My yachts" },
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
            "Only you. You save it as a PDF and decide who gets it. BlueDeck has no public list of its members.",
          link: { href: "/privacy#visibility", label: "Who sees what" },
        },
        {
          question: "Somebody does not seem right to me",
          answer:
            "Do not send money, bank details or a photo of your passport. Choose “Report” in the conversation or on the invitation, and we look into it.",
          link: { href: "#write", label: "Write to us" },
        },
        {
          question: "Whom can I write to?",
          answer:
            "The captain who invited you and everybody on your yacht. You find the message button on the invitation and on the page of the yacht.",
          link: { href: "/messages", label: "Open messages" },
        },
        {
          question: "How do I block somebody?",
          answer:
            "Choose “Block” in the conversation or on the invitation. You can remove the block in Settings, under “Blocked people”.",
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
      id: "crew",
      title: "Yattaki mürettebat",
      questions: [
        {
          question: "Çalıştığım yata nasıl katılırım?",
          answer:
            "Kaptana Crew ID’nizi veya e-posta adresinizi verin. Davet panelinizde görünür; kabul ettiğinizde yat Yatlarım sayfasında yer alır.",
          link: { href: "/yachts", label: "Yatlarım" },
        },
        {
          question: "Görevlerimi nerede bulurum?",
          answer:
            "Görevlerim sayfasında. Kontrol listesini açın, yaptıklarınızı işaretleyin, isterseniz fotoğraf ekleyin. Sonra “Listeyi tamamla”ya dokunun; kaptan görür.",
          link: { href: "/crew/tasks", label: "Görevlerim" },
        },
        {
          question: "Sertifikalarımı nasıl takip ederim?",
          answer:
            "Profilinize dosyasıyla ve bitiş tarihiyle ekleyin. Süresi dolmadan önce BlueDeck haber verir.",
          link: { href: "/profile", label: "Profilim" },
        },
        {
          question: "CV’mi nasıl hazırlarım?",
          answer:
            "CV’niz profilinizden oluşur. CV’m sayfasını açın, dilini seçin ve PDF olarak indirin. Kime vereceğinize siz karar verirsiniz.",
          link: { href: "/profile/cv", label: "CV’m" },
        },
      ],
    },
    {
      id: "yachts",
      title: "Yatlar ve ekip",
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
          question: "Arızayı nasıl bildiririz?",
          answer:
            "Yatı açıp “Arıza bildir”e dokunun, fotoğrafını çekin, sorunu birkaç kelimeyle yazın. Bunu yattaki herkes yapabilir, kimin ilgilendiğini de herkes görür.",
          link: { href: "/yachts", label: "Yatlarım" },
        },
        {
          question: "Bakımları nasıl planlarım?",
          answer:
            "Yatınızın sayfasında Bakım’ı açıp ekipmanınızı ekleyin. Makine, jeneratör ve güvenlik donanımı için hazır planlar vardır; üreticinin kılavuzuyla karşılaştırın. Çalışma saatlerini ara sıra girin, zamanı geleni BlueDeck söyler.",
          link: { href: "/yachts", label: "Yatlarım" },
        },
        {
          question: "Dinlenme saatlerimi nasıl tutarım?",
          answer:
            "Yatın sayfasında Dinlenme saatleri’ni açın, günü seçip çalıştığınız saatleri girin. BlueDeck dinlenmeyi hesaplar, sınırın altında kalanı işaretler. Ay sonunda siz ve kaptan onaylar, sayfayı PDF olarak indirirsiniz.",
          link: { href: "/yachts", label: "Yatlarım" },
        },
        {
          question: "Yat sahibine nasıl rapor veririm?",
          answer:
            "Yatınızın sayfasında Aylık rapor’u açın ve ayı seçin. İşler, bakımlar, seyirler ve masraflar tek PDF’te toplanır. Bunu yalnızca kaptanın hesabı yapabilir.",
          link: { href: "/yachts", label: "Yatlarım" },
        },
        {
          question: "Davet bağlantım çalışmıyor",
          answer:
            "Davetin gönderildiği hesapla giriş yapın. 14 günden uzun süre geçtiyse kaptandan daveti yeniden göndermesini isteyin.",
        },
        {
          question: "Bir belgeyi ekibimle nasıl paylaşırım?",
          answer:
            "Yatınızın sayfasında Belgeler’i açın ve belge için “Mürettebat görebilir”i seçin. Diğerlerini yalnızca siz görürsünüz.",
          link: { href: "/yachts", label: "Yatlarım" },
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
            "Yalnızca siz. PDF olarak indirir, kime vereceğinize kendiniz karar verirsiniz. BlueDeck’te üyelerin herkese açık bir listesi yoktur.",
          link: { href: "/privacy#visibility", label: "Kim neyi görür?" },
        },
        {
          question: "Biri bana güven vermiyor",
          answer:
            "Para, banka bilgisi veya pasaport fotoğrafı göndermeyin. Yazışmadaki veya davetteki “Şikâyet et” ile bize bildirin, inceleyelim.",
          link: { href: "#write", label: "Bize yazın" },
        },
        {
          question: "Kimlere mesaj yazabilirim?",
          answer:
            "Sizi davet eden kaptana ve yatınızdaki kişilere. Mesaj düğmesi davette ve yatın sayfasında bulunur.",
          link: { href: "/messages", label: "Mesajları aç" },
        },
        {
          question: "Birini nasıl engellerim?",
          answer:
            "Yazışmada veya davette “Engelle”yi seçin. Engeli Ayarlar’daki “Engellediğiniz kişiler” bölümünden kaldırabilirsiniz.",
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
