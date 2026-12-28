"use client";

import { useLanguage } from "../../components/LanguageProvider";
import { CheckList, ClosingCall } from "../../components/site/blocks";
import { PublicPage } from "../../components/site/PublicPage";
import { ButtonLink } from "../../components/ui/Button";
import { Card, CardBody } from "../../components/ui/Card";
import { Stack } from "../../components/ui/Page";

const copy = {
  en: {
    title: "Full CV access is coming soon",
    intro:
      "Find crew stays open to browse. Full CV, photo gallery and contact access will soon be available with a paid BlueDeck membership.",
    includesTitle: "What full access will include",
    includes: [
      "The complete CV with full name and personal details",
      "The crew member’s phone number and email address",
      "References selected for the CV, with their contact details",
      "All work experience, including experience photos",
      "All their photos, not only those on the profile",
    ],
    openTitle: "What stays open",
    open: [
      "Browsing crew profiles with masked names and professional details",
      "Crew members always see their own CV and photo gallery",
      "Employers can open the CV of candidates who applied to their own job posts, unless the application is withdrawn",
    ],
    statusTitle: "Plans and prices",
    status:
      "Plans and prices have not been announced yet. Nothing is charged today. Contact us if you would like to hear when full access opens.",
    contact: "Contact BlueDeck",
    findCrew: "Back to Find crew",
  },
  tr: {
    title: "Tam CV erişimi yakında",
    intro:
      "Mürettebat Bul’a göz atmak açık kalıyor. Tam CV, fotoğraf galerisi ve iletişim erişimi yakında ücretli BlueDeck üyeliğiyle açılacak.",
    includesTitle: "Tam erişim neleri kapsayacak",
    includes: [
      "Tam ad ve kişisel bilgilerle eksiksiz CV",
      "Adayın telefon numarası ve e-posta adresi",
      "CV için seçilmiş referanslar ve iletişim bilgileri",
      "Deneyim fotoğraflarıyla birlikte tüm iş deneyimi",
      "Yalnızca profildekiler değil, bütün fotoğraflar",
    ],
    openTitle: "Açık kalanlar",
    open: [
      "Maskeli adlar ve profesyonel bilgilerle mürettebat profillerine göz atmak",
      "Mürettebat kendi CV’sini ve fotoğraf galerisini her zaman görür",
      "İşverenler, kendi ilanlarına başvuran adayların CV’sini başvuru geri çekilmediği sürece açabilir",
    ],
    statusTitle: "Planlar ve fiyatlar",
    status:
      "Planlar ve fiyatlar henüz açıklanmadı. Bugün herhangi bir ücret alınmıyor. Tam erişim açıldığında haber almak isterseniz bize yazın.",
    contact: "BlueDeck ile iletişime geç",
    findCrew: "Mürettebat Bul’a dön",
  },
} as const;

export function PricingPage() {
  const c = copy[useLanguage().language];
  return (
    <PublicPage title={c.title} intro={c.intro} width="narrow">
      <Stack>
        <Card title={c.includesTitle}>
          <CardBody>
            <CheckList items={c.includes} />
          </CardBody>
        </Card>
        <Card title={c.openTitle}>
          <CardBody>
            <CheckList items={c.open} />
          </CardBody>
        </Card>
      </Stack>
      <ClosingCall title={c.statusTitle} text={c.status}>
        <ButtonLink href="/find-crew">{c.findCrew}</ButtonLink>
        <ButtonLink href="/support" tone="primary">
          {c.contact}
        </ButtonLink>
      </ClosingCall>
    </PublicPage>
  );
}
