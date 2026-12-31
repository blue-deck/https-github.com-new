"use client";

import { useLanguage } from "../../components/LanguageProvider";
import {
  ClosingCall,
  Questions,
  Showcase,
  Steps,
  TextSection,
} from "../../components/site/blocks";
import {
  ExpensesPreview,
  LogPreview,
  MaintenancePreview,
  RestPreview,
  StockPreview,
  WorkPreview,
} from "../../components/site/modulePreviews";
import {
  ChecklistPreview,
  CrewListPreview,
  CrewPreview,
  DocumentsPreview,
  YachtPreview,
} from "../../components/site/previews";
import { SiteFooter } from "../../components/site/SiteFooter";
import { ButtonLink } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Page } from "../../components/ui/Page";
import { useAccountAccess } from "../../lib/accountAccess";
import styles from "./features.module.css";

const copy = {
  en: {
    title: "Run your yacht in one place",
    text: "Defects, maintenance, checklists, inventory, logbook, hours of rest, expenses and documents, kept together for every yacht. Made for captains, owners and yacht management.",
    signUp: "Create account",
    myYachts: "Open my yachts",
    parts: [
      {
        title: "Report a defect in half a minute",
        text: "Whoever sees it takes a photo and says where it is. Everybody on board knows who takes care of it, what it waits for and when it is done.",
      },
      {
        title: "Services by date and by running hours",
        text: "Add your engines, generator and safety equipment with ready-made service plans. BlueDeck counts days and hours, reminds you in time and keeps the whole history with photos.",
      },
      {
        title: "Checklists that come back by themselves",
        text: "Write the tasks and hand the list to somebody on board: once, or again every day, week or month. You see what is done, with photos.",
      },
      {
        title: "Know what is on board",
        text: "Spares, provisions and safety equipment with their place and amount. Whatever runs low goes on the shopping list by itself, and use-by dates are watched.",
      },
      {
        title: "The logbook, month by month",
        text: "Voyages with weather, miles and engine hours, fuel and water, drills and incidents. The month is ready as a PDF.",
      },
      {
        title: "Hours of rest without a calculator",
        text: "Everybody marks when they worked. BlueDeck checks the day and the week against the limits of the Maritime Labour Convention, and the month is one page to sign.",
      },
      {
        title: "Receipts that do not get lost",
        text: "Photograph the receipt and write down the amount. At the end of the month the owner gets one PDF with everything that was done and spent.",
      },
      {
        title: "No expiry date slips by",
        text: "Keep ship’s papers, insurance and certificates here. BlueDeck reminds you a month before, a week before and on the day itself. You choose what your crew can see.",
      },
      {
        title: "Your crew on one list",
        text: "Invite people by Crew ID or email. Once they accept, you see their position and contact details, and when their papers expire.",
      },
      {
        title: "The IMO crew list, already filled in",
        text: "FAL Form 5 opens with the details of your yacht and the people on board. Add the port and the date, check it and download the PDF.",
      },
    ],
    startTitle: "How to begin",
    steps: [
      {
        title: "Create your account",
        text: "Choose captain, owner or yacht management.",
      },
      {
        title: "Add your yacht",
        text: "Name, type, model and crew size are enough.",
      },
      {
        title: "Invite your crew",
        text: "They accept with their own BlueDeck account.",
      },
    ],
    questionsTitle: "Questions",
    questions: [
      {
        question: "Does my crew need an account?",
        answer:
          "Yes. Everybody accepts the invitation with their own account and finds their yacht and their tasks right on the dashboard.",
      },
      {
        question: "Who can see what is stored here?",
        answer:
          "The account that added the yacht sees everything. Crew see the work, maintenance, inventory and logbook of the yacht, and only their own checklists, expenses and hours. Of the documents they see what you share. Nobody else sees anything.",
        link: { href: "/trust", label: "Trust and privacy" },
      },
      {
        question: "Can I manage more than one yacht?",
        answer:
          "Yes. Every yacht keeps its own crew and records, and you change between them under My yachts.",
      },
      {
        question: "Does it work without a connection?",
        answer:
          "On your own phone or computer, pages you have opened before stay readable at sea. To change something you need a connection.",
      },
    ],
    end: "Your yacht can be on BlueDeck today",
    endText: "If you have a question first, just write to us.",
    write: "Write to us",
  },
  tr: {
    title: "Yatınızı tek yerden yönetin",
    text: "Arızalar, bakım, kontrol listeleri, envanter, seyir defteri, dinlenme saatleri, masraflar ve belgeler her yat için bir arada. Kaptanlar, yat sahipleri ve yat yönetimleri için.",
    signUp: "Hesap aç",
    myYachts: "Yatlarımı aç",
    parts: [
      {
        title: "Arıza yarım dakikada bildirilir",
        text: "Gören fotoğrafını çeker, yerini yazar. Kimin ilgilendiğini, neyin beklendiğini ve ne zaman bittiğini yattaki herkes görür.",
      },
      {
        title: "Bakımlar tarihe ve çalışma saatine göre",
        text: "Makinelerinizi, jeneratörü ve güvenlik donanımını hazır bakım planlarıyla ekleyin. BlueDeck günü ve saati sayar, zamanında hatırlatır, bütün geçmişi fotoğraflarıyla saklar.",
      },
      {
        title: "Kendiliğinden yenilenen kontrol listeleri",
        text: "Görevleri yazın, listeyi yattaki birine verin: bir kez ya da her gün, her hafta, her ay yeniden. Neyin yapıldığını fotoğraflarıyla görün.",
      },
      {
        title: "Yatta ne var, ne eksik, belli",
        text: "Yedek parça, kumanya ve güvenlik malzemesi; yeri ve miktarıyla. Azalan kendiliğinden alışveriş listesine girer, son kullanma tarihleri izlenir.",
      },
      {
        title: "Seyir defteri, ay ay",
        text: "Hava, mil ve makine saatleriyle seyirler; yakıt ve su, tatbikatlar ve olaylar. Ay sonunda PDF’i hazırdır.",
      },
      {
        title: "Dinlenme saatleri hesap makinesiz",
        text: "Herkes çalıştığı saatleri işaretler. BlueDeck günü ve haftayı Denizcilik Çalışma Sözleşmesi’nin sınırlarıyla karşılaştırır; ay, imzaya hazır tek sayfadır.",
      },
      {
        title: "Fişler kaybolmaz",
        text: "Fişin fotoğrafını çekin, tutarı yazın. Ay sonunda yat sahibine yapılan işleri ve harcamaları tek PDF’te verin.",
      },
      {
        title: "Hiçbir belgenin süresi gözden kaçmaz",
        text: "Yat evrakını, sigortayı ve sertifikaları burada saklayın. BlueDeck bir ay önce, bir hafta önce ve son gün hatırlatır. Ekibin neyi göreceğini siz seçersiniz.",
      },
      {
        title: "Ekibiniz tek listede",
        text: "Crew ID veya e-postayla davet edin. Kabul eden kişinin pozisyonunu, iletişim bilgilerini ve belgelerinin ne zaman dolacağını görürsünüz.",
      },
      {
        title: "IMO mürettebat listesi dolu gelir",
        text: "FAL Form 5, yatınızın ve yattaki ekibin bilgileriyle açılır. Limanı ve tarihi ekleyin, kontrol edin ve PDF olarak indirin.",
      },
    ],
    startTitle: "Nasıl başlanır?",
    steps: [
      {
        title: "Hesabınızı açın",
        text: "Kaptan, yat sahibi veya yat yönetimi seçin.",
      },
      {
        title: "Yatınızı ekleyin",
        text: "Adı, türü, modeli ve mürettebat sayısı yeterlidir.",
      },
      {
        title: "Ekibinizi davet edin",
        text: "Herkes kendi BlueDeck hesabıyla kabul eder.",
      },
    ],
    questionsTitle: "Sorular",
    questions: [
      {
        question: "Ekibimin de hesabı olmalı mı?",
        answer:
          "Evet. Herkes daveti kendi hesabıyla kabul eder; yatını ve görevlerini panelinde bulur.",
      },
      {
        question: "Buradaki bilgileri kim görür?",
        answer:
          "Yatı ekleyen hesap her şeyi görür. Mürettebat yatın işlerini, bakımını, envanterini ve seyir defterini görür; kontrol listelerinin, masrafların ve çalışma saatlerinin yalnızca kendine ait olanlarını, belgelerin de paylaştıklarınızı. Başka hiç kimse bir şey görmez.",
        link: { href: "/trust", label: "Güven ve gizlilik" },
      },
      {
        question: "Birden fazla yatı yönetebilir miyim?",
        answer:
          "Evet. Her yatın ekibi ve kayıtları ayrı durur; Yatlarım sayfasından birinden diğerine geçersiniz.",
      },
      {
        question: "Bağlantı yokken çalışır mı?",
        answer:
          "Kendi telefonunuzda veya bilgisayarınızda daha önce açtığınız sayfaları denizde de okuyabilirsiniz. Değişiklik yapmak için bağlantı gerekir.",
      },
    ],
    end: "Yatınız bugün BlueDeck’te olabilir",
    endText: "Önce bir sorunuz varsa bize yazmanız yeterli.",
    write: "Bize yazın",
  },
};

const previews = [
  WorkPreview,
  MaintenancePreview,
  ChecklistPreview,
  StockPreview,
  LogPreview,
  RestPreview,
  ExpensesPreview,
  DocumentsPreview,
  CrewPreview,
  CrewListPreview,
];

/** What BlueDeck does on a yacht, for those who do not use it yet. */
export function FeaturesPage() {
  const c = copy[useLanguage().language];
  return (
    <>
      <Page>
        <Showcase level="h1" title={c.title} text={c.text} action={<Begin />}>
          <YachtPreview first />
        </Showcase>
        {c.parts.map(({ title, text }, index) => {
          const Preview = previews[index];
          return (
            <section key={title} className={styles.part}>
              <div>
                <h2>{title}</h2>
                <p>{text}</p>
              </div>
              <Preview />
            </section>
          );
        })}
        <TextSection title={c.startTitle}>
          <Steps items={c.steps} />
        </TextSection>
        <TextSection title={c.questionsTitle}>
          <Card>
            <Questions items={c.questions} />
          </Card>
        </TextSection>
        <ClosingCall title={c.end} text={c.endText}>
          <ButtonLink href="/support#write">{c.write}</ButtonLink>
          <Begin />
        </ClosingCall>
      </Page>
      <SiteFooter />
    </>
  );
}

/** Members go to where they work, visitors open an account first. */
function Begin() {
  const c = copy[useLanguage().language];
  const { capabilities } = useAccountAccess();
  const { href, label } = capabilities
    ? { href: "/yachts", label: c.myYachts }
    : { href: "/signup?next=%2Fyachts", label: c.signUp };
  return (
    <ButtonLink href={href} tone="primary">
      {label}
    </ButtonLink>
  );
}
