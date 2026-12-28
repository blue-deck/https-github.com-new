"use client";

import { Download, Flag, KeyRound, Ship } from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { ClosingCall, Explained, Features } from "../../components/site/blocks";
import { PublicPage } from "../../components/site/PublicPage";
import { ButtonLink } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Stack } from "../../components/ui/Page";

// A short version of the Privacy Policy: every sentence here stands there too.
const copy = {
  en: {
    title: "Trust and privacy",
    intro:
      "Who sees your information, how your account is protected, and what you can do yourself.",
    who: "Who sees what of a crew profile",
    viewers: [
      {
        title: "Everyone",
        text: "A shortened name, position, location, nationality, availability, languages, experience and the photos you choose. Your phone number, email and documents are not shown.",
      },
      {
        title: "Captains, owners and yacht management",
        text: "When they are logged in, also the personal details you added, such as height or visible tattoos.",
      },
      {
        title: "An employer you apply to",
        text: "Your full CV with your name and contact details. This ends when you withdraw the application.",
      },
      {
        title: "The captain or owner of the yacht you join",
        text: "Your contact details, the names and expiry dates of the documents you show on your CV, and what the official crew list needs.",
      },
      { title: "Only you", text: "The files of your documents." },
    ],
    login: "A safe login",
    loginText:
      "An account opens once its email address is confirmed. On a shared computer you are logged out after two hours without activity.",
    yacht: "Every yacht for itself",
    yachtText:
      "Only the people who run a yacht see its records. Crew see the checklists they were given.",
    report: "Report and block",
    reportText:
      "You can report people, job posts and conversations, and block people. We do not tell them that it was you.",
    data: "Your data is yours",
    dataText:
      "Download a copy of your data or delete your account at any time in Settings. We do not sell personal information and use no advertising or tracking cookies.",
    closing: "Would you like to know the details?",
    closingText: "The Privacy Policy explains everything step by step.",
    policy: "Privacy Policy",
    ask: "Ask us",
  },
  tr: {
    title: "Güven ve gizlilik",
    intro:
      "Bilgilerinizi kim görür, hesabınız nasıl korunur ve siz neler yapabilirsiniz.",
    who: "Mürettebat profilinde kim neyi görür",
    viewers: [
      {
        title: "Herkes",
        text: "Kısaltılmış adınızı, pozisyonunuzu, konumunuzu, uyruğunuzu, uygunluğunuzu, dillerinizi, deneyiminizi ve seçtiğiniz fotoğrafları. Telefonunuz, e-postanız ve belgeleriniz görünmez.",
      },
      {
        title: "Kaptanlar, yat sahipleri ve yat yönetimleri",
        text: "Giriş yaptıklarında, eklediğiniz boy veya görünür dövme gibi kişisel bilgileri de.",
      },
      {
        title: "Başvurduğunuz işveren",
        text: "Adınız ve iletişim bilgilerinizle birlikte CV’nizin tamamını. Başvurunuzu geri çektiğinizde bu erişim sona erer.",
      },
      {
        title: "Katıldığınız yatın kaptanı veya sahibi",
        text: "İletişim bilgilerinizi, CV’nizde gösterdiğiniz belgelerin adını ve geçerlilik tarihini, resmi mürettebat listesi için gerekenleri.",
      },
      { title: "Yalnızca siz", text: "Belgelerinizin dosyalarını." },
    ],
    login: "Güvenli giriş",
    loginText:
      "Hesap, e-posta adresi onaylandığında açılır. Ortak bir bilgisayarda iki saat işlem yapılmazsa oturum kendiliğinden kapanır.",
    yacht: "Her yat kendi içinde",
    yachtText:
      "Bir yatın kayıtlarını yalnızca o yatı yönetenler görür. Mürettebat kendisine verilen kontrol listelerini görür.",
    report: "Şikâyet ve engelleme",
    reportText:
      "Kişileri, ilanları ve yazışmaları şikâyet edebilir, kişileri engelleyebilirsiniz. Karşı tarafa bunu sizin yaptığınız söylenmez.",
    data: "Verileriniz sizindir",
    dataText:
      "Ayarlar’dan verilerinizin bir kopyasını indirebilir, hesabınızı istediğiniz an silebilirsiniz. Kişisel bilgi satmayız, reklam veya takip çerezi kullanmayız.",
    closing: "Ayrıntıları merak ediyor musunuz?",
    closingText: "Gizlilik Politikası her şeyi adım adım anlatır.",
    policy: "Gizlilik Politikası",
    ask: "Bize sorun",
  },
};

export function TrustPage() {
  const c = copy[useLanguage().language];
  return (
    <PublicPage title={c.title} intro={c.intro}>
      <Stack>
        <Card title={c.who}>
          <Explained items={c.viewers} />
        </Card>
        <Features
          level="h2"
          items={[
            { icon: KeyRound, title: c.login, text: c.loginText },
            { icon: Ship, title: c.yacht, text: c.yachtText },
            { icon: Flag, title: c.report, text: c.reportText },
            { icon: Download, title: c.data, text: c.dataText },
          ]}
        />
      </Stack>
      <ClosingCall title={c.closing} text={c.closingText}>
        <ButtonLink href="/support">{c.ask}</ButtonLink>
        <ButtonLink href="/privacy" tone="primary">
          {c.policy}
        </ButtonLink>
      </ClosingCall>
    </PublicPage>
  );
}
