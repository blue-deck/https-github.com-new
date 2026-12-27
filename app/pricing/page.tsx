"use client";

import Link from "next/link";
import { ArrowRight, Check, Search } from "lucide-react";
import { useLanguage } from "../components/LanguageProvider";
import { PublicPageShell } from "../components/PublicSiteChrome";

const copy = {
  en: {
    eyebrow: "Membership",
    title: "Full crew CV access is coming soon",
    intro:
      "Find Crew stays open to browse. Full Crew Portal, CV and contact access will soon be available with a paid BlueDeck membership.",
    includesTitle: "What full access will include",
    includes: [
      "The complete Crew CV with full name, date of birth and personal details",
      "The crew member’s phone number and email address",
      "References selected for the CV, with their contact details",
      "All work experience, including experience photos",
      "The Crew Portal photo gallery linked from the CV QR code",
    ],
    openTitle: "What stays open",
    open: [
      "Browsing Find Crew profiles with masked names and professional details",
      "Crew members always see their own Crew Portal and CV",
      "Employers can open the CV of candidates who applied to their own job posts, unless the application is withdrawn",
    ],
    statusTitle: "Plans and prices",
    status:
      "Plans and prices have not been announced yet. Nothing is charged today. Contact us if you would like to hear when full access opens.",
    contact: "Contact BlueDeck",
    findCrew: "Back to Find Crew",
  },
  tr: {
    eyebrow: "Üyelik",
    title: "Tam crew CV erişimi yakında",
    intro:
      "Find Crew’a göz atmak açık kalıyor. Tam Crew Portal, CV ve iletişim erişimi yakında ücretli BlueDeck üyeliğiyle açılacak.",
    includesTitle: "Tam erişim neleri kapsayacak",
    includes: [
      "Tam ad, doğum tarihi ve kişisel bilgilerle eksiksiz Crew CV",
      "Crew üyesinin telefon numarası ve e-posta adresi",
      "CV için seçilmiş referanslar ve iletişim bilgileri",
      "Deneyim fotoğraflarıyla birlikte tüm iş deneyimi",
      "CV’deki QR kodun açtığı Crew Portal fotoğraf galerisi",
    ],
    openTitle: "Açık kalanlar",
    open: [
      "Maskeli adlar ve profesyonel bilgilerle Find Crew profillerine göz atmak",
      "Crew üyeleri kendi Crew Portal ve CV’lerini her zaman görür",
      "İşverenler, kendi ilanlarına başvuran adayların CV’sini başvuru geri çekilmediği sürece açabilir",
    ],
    statusTitle: "Planlar ve fiyatlar",
    status:
      "Planlar ve fiyatlar henüz açıklanmadı. Bugün herhangi bir ücret alınmıyor. Tam erişim açıldığında haber almak isterseniz bize yazın.",
    contact: "BlueDeck ile iletişime geç",
    findCrew: "Find Crew’a dön",
  },
} as const;

export default function PricingPage() {
  const { language } = useLanguage();
  const text = copy[language === "tr" ? "tr" : "en"];

  return (
    <PublicPageShell eyebrow={text.eyebrow} title={text.title} intro={text.intro}>
      <div data-i18n-ignore>
        <section className="bd-section pt-4">
          <div className="grid gap-5 md:grid-cols-2">
            <article className="bd-editorial-card">
              <h2 className="text-2xl font-semibold text-[#071f3c]">{text.includesTitle}</h2>
              <ul className="mt-5 space-y-3">
                {text.includes.map((item) => (
                  <li key={item} className="flex items-start gap-3 leading-7 text-[#5b7088]">
                    <Check className="mt-1.5 h-4 w-4 shrink-0 text-cyan-700" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
            <article className="bd-editorial-card">
              <h2 className="text-2xl font-semibold text-[#071f3c]">{text.openTitle}</h2>
              <ul className="mt-5 space-y-3">
                {text.open.map((item) => (
                  <li key={item} className="flex items-start gap-3 leading-7 text-[#5b7088]">
                    <Search className="mt-1.5 h-4 w-4 shrink-0 text-cyan-700" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>

        <section className="bd-public-container pb-20">
          <div className="bd-cta-band">
            <div>
              <p className="bd-kicker">{text.statusTitle}</p>
              <p className="mt-3 max-w-2xl text-lg leading-8 text-[#07182d]">{text.status}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/find-crew" className="bd-secondary-cta">
                {text.findCrew}
              </Link>
              <Link href="/contact" className="bd-primary-cta">
                {text.contact}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
