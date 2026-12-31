"use client";

import {
  ArrowRight,
  LockKeyhole,
  ShieldCheck,
  UserRoundCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { yachtModules } from "../../[lang]/yachts/[id]/modules";
import { BlogCards } from "../../[lang]/blog/BlogCards";
import { useAccountAccess } from "../../lib/accountAccess";
import type { ArticleSummary } from "../../lib/blog";
import type { Language } from "../../lib/languages";
import { useLanguage } from "../LanguageProvider";
import { ClosingCall, Features, Showcase, Steps } from "../site/blocks";
import { YachtPreview } from "../site/previews";
import { SiteFooter } from "../site/SiteFooter";
import { ButtonLink } from "../ui/Button";
import { PageMotion } from "../ui/PageMotion";
import { HomeHero } from "./HomeHero";
import styles from "./home.module.css";

const copy = {
  en: {
    yacht: {
      title: "Open your yacht and know where things stand.",
      text: "What is broken, which service is due, what has to be bought and which papers expire soon: all of it on the page of your yacht, on the phone as well as on the computer.",
      open: "See the features",
    },
    parts: "What your day on board needs",
    allParts: "All features",
    features: [
      {
        title: "Defects and work",
        text: "Take a photo, say where it is. Everybody sees who takes care of it and when it is done.",
      },
      {
        title: "Maintenance",
        text: "Service plans by date and running hours. BlueDeck reminds you and keeps the history.",
      },
      {
        title: "Checklists",
        text: "Hand out the tasks and follow them with photos. A list comes back by itself every day, week or month.",
      },
      {
        title: "Inventory",
        text: "Spares, provisions and safety equipment. What runs low is on the shopping list.",
      },
      {
        title: "Logbook",
        text: "Voyages, fuel, drills and incidents, ready as a PDF every month.",
      },
      {
        title: "Hours of rest",
        text: "Checked against the Maritime Labour Convention, on one page to sign.",
      },
      {
        title: "Expenses",
        text: "Photograph the receipt, write down the amount. The owner gets one PDF a month.",
      },
      {
        title: "Documents",
        text: "Ship’s papers, insurance and certificates in one place. You hear about it before one of them expires.",
      },
      {
        title: "Crew and IMO list",
        text: "Everybody on board with their papers. The IMO crew list opens filled in with them.",
      },
    ],
    lead: {
      title: "For captains, owners and management",
      text: "Add your yacht, invite your crew and hand out the work. You run several yachts from the same account.",
      picture:
        "A white superyacht cruising across the sparkling blue Mediterranean Sea",
      create: "Create a manager account",
      open: "Open my yachts",
    },
    crew: {
      title: "For the crew on board",
      text: "Your tasks, your hours of rest and the papers of the yacht are in your pocket, and you write to your captain directly. Keep your certificates here and get your CV ready.",
      picture:
        "Five professional yacht crew members together on deck in white and navy uniforms",
      create: "Create a crew account",
      open: "Open my dashboard",
    },
    begin: "On board in three steps",
    steps: [
      {
        title: "Create your account",
        text: "It takes a minute. Choose captain, owner, management or crew.",
      },
      {
        title: "Add your yacht",
        text: "Name, type, model and crew size are enough.",
      },
      {
        title: "Invite your crew",
        text: "By Crew ID or email. They accept with their own account.",
      },
    ],
    trustTitle: "Trust and privacy",
    more: "How we protect your data",
    trust: [
      {
        title: "Your yacht stays private",
        text: "Whoever added the yacht sees everything, the crew only what is meant for them. Nobody else sees anything.",
      },
      {
        title: "Papers under lock",
        text: "Files are never public. They open only for people who may see them.",
      },
      {
        title: "Your data belongs to you",
        text: "Download all of it in one file, or delete your account whenever you like.",
      },
    ],
    posts: "From the blog",
    allPosts: "All articles",
    start: "If you’re ready, let’s get started.",
    startText: "Your BlueDeck account is open in a minute.",
    signUp: "Create account",
  },
  tr: {
    yacht: {
      title: "Yatınızı açın, durumu bir bakışta görün.",
      text: "Ne arızalı, hangi bakımın zamanı geldi, ne alınacak, hangi belgenin süresi doluyor? Hepsi yatınızın sayfasında; telefonda da, bilgisayarda da.",
      open: "Özellikleri gör",
    },
    parts: "Teknedeki gününüz için ne gerekiyorsa",
    allParts: "Bütün özellikler",
    features: [
      {
        title: "Arızalar ve işler",
        text: "Fotoğrafını çekin, yerini yazın. Kimin ilgilendiğini ve ne zaman bittiğini herkes görür.",
      },
      {
        title: "Bakım",
        text: "Tarihe ve çalışma saatine göre bakım planı. BlueDeck hatırlatır, geçmişi saklar.",
      },
      {
        title: "Kontrol listeleri",
        text: "Görevleri dağıtın, fotoğraflarıyla takip edin. Liste her gün, hafta veya ay kendiliğinden yenilenir.",
      },
      {
        title: "Envanter",
        text: "Yedek parça, kumanya, güvenlik malzemesi. Azalan, alışveriş listesinde görünür.",
      },
      {
        title: "Seyir defteri",
        text: "Seyirler, yakıt, tatbikatlar ve olaylar; her ay PDF olarak hazır.",
      },
      {
        title: "Dinlenme saatleri",
        text: "Denizcilik Çalışma Sözleşmesi’ne göre denetlenir, imzaya tek sayfada hazırlanır.",
      },
      {
        title: "Masraflar",
        text: "Fişin fotoğrafını çekin, tutarı yazın. Yat sahibi ayda bir tek PDF alır.",
      },
      {
        title: "Belgeler",
        text: "Yat evrakı, sigorta ve sertifikalar tek yerde. Birinin süresi dolmadan önce haber alırsınız.",
      },
      {
        title: "Mürettebat ve IMO listesi",
        text: "Yattaki herkes, belgeleriyle. IMO mürettebat listesi bu bilgilerle dolu açılır.",
      },
    ],
    lead: {
      title: "Kaptanlar, yat sahipleri ve yönetimler",
      text: "Yatınızı ekleyin, ekibinizi davet edin, işleri dağıtın. Birden fazla yatı aynı hesaptan yönetirsiniz.",
      picture:
        "Akdeniz’in parıldayan mavi sularında seyreden beyaz bir süperyat",
      create: "Yönetici hesabı aç",
      open: "Yatlarımı aç",
    },
    crew: {
      title: "Yattaki mürettebat",
      text: "Görevleriniz, dinlenme saatleriniz ve yatın belgeleri cebinizde; kaptanınıza doğrudan yazarsınız. Sertifikalarınızı burada saklayın, CV’nizi hazırlayın.",
      picture:
        "Beyaz ve lacivert üniformalarıyla güvertede bir araya gelen beş profesyonel yat çalışanı",
      create: "Mürettebat hesabı aç",
      open: "Panelimi aç",
    },
    begin: "Üç adımda başlayın",
    steps: [
      {
        title: "Hesabınızı açın",
        text: "Bir dakika sürer. Kaptan, yat sahibi, yönetim veya mürettebat seçin.",
      },
      {
        title: "Yatınızı ekleyin",
        text: "Adı, türü, modeli ve mürettebat sayısı yeterlidir.",
      },
      {
        title: "Ekibinizi davet edin",
        text: "Crew ID veya e-postayla. Herkes kendi hesabıyla kabul eder.",
      },
    ],
    trustTitle: "Güven ve gizlilik",
    more: "Verilerinizi nasıl koruyoruz",
    trust: [
      {
        title: "Yatınız size özel kalır",
        text: "Yatı ekleyen her şeyi, mürettebat kendisi için olanı görür. Başka hiç kimse bir şey görmez.",
      },
      {
        title: "Belgeler kilit altında",
        text: "Dosyalar herkese açık değildir; yalnızca görmesi gereken kişiye açılır.",
      },
      {
        title: "Verileriniz sizindir",
        text: "Hepsini tek dosyada indirin ya da hesabınızı dilediğiniz an silin.",
      },
    ],
    posts: "Blogdan",
    allPosts: "Bütün yazılar",
    start: "Eğer hazırsan, başlayalım.",
    startText: "BlueDeck hesabınız bir dakikada açılır.",
    signUp: "Hesap aç",
  },
};

const featureIcons = [
  yachtModules.work.icon,
  yachtModules.maintenance.icon,
  yachtModules.checklists.icon,
  yachtModules.inventory.icon,
  yachtModules.logbook.icon,
  yachtModules.rest.icon,
  yachtModules.expenses.icon,
  yachtModules.documents.icon,
  yachtModules.crew.icon,
];
const trustIcons = [ShieldCheck, LockKeyhole, UserRoundCheck];

export function HomePage({
  posts,
  displayFont,
}: {
  posts: Record<Language, ArticleSummary[]>;
  /** The class that brings the font of the headline. */
  displayFont?: string;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <PageMotion>
      <main id="main-content" className={displayFont}>
        <HomeHero />
        <div className={styles.sections}>
          <Showcase
            title={c.yacht.title}
            text={c.yacht.text}
            action={
              <ButtonLink href="/features" tone="primary">
                {c.yacht.open}
              </ButtonLink>
            }
          >
            <YachtPreview />
          </Showcase>
          <Section title={c.parts} href="/features" more={c.allParts}>
            <Features
              columns={3}
              items={c.features.map((feature, index) => ({
                ...feature,
                icon: featureIcons[index],
              }))}
            />
          </Section>
          <ForWhom />
          <Section title={c.begin}>
            <Steps items={c.steps} />
          </Section>
          <Section title={c.trustTitle} href="/trust" more={c.more}>
            <ul className={styles.trust}>
              {c.trust.map(({ title, text }, index) => {
                const Icon = trustIcons[index];
                return (
                  <li key={title}>
                    <Icon aria-hidden />
                    <div>
                      <h3>{title}</h3>
                      <p>{text}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>
          {posts[language].length ? (
            <Section title={c.posts} href="/blog" more={c.allPosts}>
              <BlogCards articles={posts[language]} />
            </Section>
          ) : null}
          <div className={styles.forVisitors}>
            <ClosingCall title={c.start} text={c.startText}>
              <ButtonLink href="/signup" tone="primary">
                {c.signUp}
              </ButtonLink>
            </ClosingCall>
          </div>
        </div>
      </main>
      <SiteFooter />
    </PageMotion>
  );
}

function Section({
  title,
  href,
  more,
  children,
}: {
  title: string;
  /** Where there is more about it. */
  href?: string;
  more?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className={styles.head}>
        <h2>{title}</h2>
        {href ? (
          <Link href={href}>
            {more}
            <ArrowRight aria-hidden />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** The two sides of a yacht: who runs it, and who works on board. */
function ForWhom() {
  const c = copy[useLanguage().language];
  const { status, capabilities } = useAccountAccess();
  const member = status === "ready" ? capabilities : null;
  const ways = [
    {
      ...c.lead,
      file: "yacht-under-way-v1",
      href: member?.canManageYachts ? "/yachts" : "/signup?next=%2Fyachts",
      label: member?.canManageYachts ? c.lead.open : c.lead.create,
      shown: !member || member.canManageYachts,
    },
    {
      ...c.crew,
      file: "crew-on-deck-v1",
      href: member?.worksOnBoard ? "/dashboard" : "/signup/crew",
      label: member?.worksOnBoard ? c.crew.open : c.crew.create,
      shown: !member || member.worksOnBoard,
    },
  ];
  return (
    <div className={styles.ways}>
      {ways.map(({ title, text, picture, href, label, file, shown }) => (
        <section key={file} className={styles.way}>
          <Image
            src={`/media/${file}.webp`}
            alt={picture}
            width={1536}
            height={1024}
            sizes="(max-width: 767px) 100vw, 552px"
          />
          <div>
            <h2>{title}</h2>
            <p>{text}</p>
            {shown ? (
              <ButtonLink href={href} tone="primary">
                {label}
              </ButtonLink>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}
