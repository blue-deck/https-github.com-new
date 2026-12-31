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
    who: "Who sees what of you",
    viewers: [
      {
        title: "Only you",
        text: "Your profile, your CV, your photos and the files of your documents. You decide who gets your CV.",
      },
      {
        title: "The captain or owner of the yacht you join",
        text: "Your contact details, the names and expiry dates of the documents you show on your CV, what the official crew list needs, and your hours of work and rest there. When you leave the yacht, only the hours stay.",
      },
      {
        title: "Everybody else on that yacht",
        text: "Your name, your position, and what you write and do in the records of the yacht.",
      },
      {
        title: "People you write with",
        text: "Your name and your messages.",
      },
      {
        title: "Everyone else",
        text: "Nothing. BlueDeck has no public list of its members.",
      },
    ],
    login: "A safe login",
    loginText:
      "An account opens once its email address is confirmed. On a shared computer you are logged out after two hours without activity.",
    yacht: "Every yacht for itself",
    yachtText:
      "Only whoever runs a yacht sees all of its records. Crew share the daily work, and see the checklists they were given, the documents shared with them, and their own hours and expenses.",
    report: "Report and block",
    reportText:
      "You can report people and conversations, and block people. We do not tell them that it was you.",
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
    who: "Sizinle ilgili kim neyi görür",
    viewers: [
      {
        title: "Yalnızca siz",
        text: "Profilinizi, CV’nizi, fotoğraflarınızı ve belgelerinizin dosyalarını. CV’nizin kime gideceğine siz karar verirsiniz.",
      },
      {
        title: "Katıldığınız yatın kaptanı veya sahibi",
        text: "İletişim bilgilerinizi, CV’nizde gösterdiğiniz belgelerin adını ve geçerlilik tarihini, resmi mürettebat listesi için gerekenleri ve oradaki çalışma saatlerinizi. Yattan ayrıldığınızda yalnızca saatler kalır.",
      },
      {
        title: "O yattaki diğer kişiler",
        text: "Adınızı, pozisyonunuzu, yatın kayıtlarında yazdıklarınızı ve yaptıklarınızı.",
      },
      {
        title: "Yazıştığınız kişiler",
        text: "Adınızı ve mesajlarınızı.",
      },
      {
        title: "Diğer herkes",
        text: "Hiçbir şeyi. BlueDeck’te üyelerin herkese açık bir listesi yoktur.",
      },
    ],
    login: "Güvenli giriş",
    loginText:
      "Hesap, e-posta adresi onaylandığında açılır. Ortak bir bilgisayarda iki saat işlem yapılmazsa oturum kendiliğinden kapanır.",
    yacht: "Her yat kendi içinde",
    yachtText:
      "Bir yatın bütün kayıtlarını yalnızca o yatı yöneten görür. Mürettebat günlük işleri birlikte yürütür; kendisine verilen kontrol listelerini, kendisiyle paylaşılan belgeleri, kendi saatlerini ve masraflarını görür.",
    report: "Şikâyet ve engelleme",
    reportText:
      "Kişileri ve yazışmaları şikâyet edebilir, kişileri engelleyebilirsiniz. Karşı tarafa bunu sizin yaptığınız söylenmez.",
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
