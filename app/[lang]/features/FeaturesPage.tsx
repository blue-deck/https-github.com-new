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
    text: "Your crew, checklists, documents and the IMO crew list, kept together for every yacht. Made for captains, owners and yacht management.",
    signUp: "Create account",
    myYachts: "Open my yachts",
    myDeck: "Open My Deck",
    parts: [
      {
        title: "Your crew on one list",
        text: "Invite people by Crew ID or email. Once they accept, you see their position and contact details, and when their papers expire.",
      },
      {
        title: "Checklists that come back by themselves",
        text: "Write the tasks and hand the list to somebody on board: once, or again every day, week or month. You see what is done, with photos.",
      },
      {
        title: "No expiry date slips by",
        text: "Keep ship’s papers, insurance and certificates here. BlueDeck reminds you a month before, a week before and on the day itself. You choose what your crew can see.",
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
          "Yes. Everybody accepts the invitation with their own account and finds their yacht and their tasks under My Deck.",
      },
      {
        question: "Who can see what is stored here?",
        answer:
          "The account that added the yacht sees everything. Crew see their own checklists and the documents you share with them. Nobody else sees anything.",
        link: { href: "/trust", label: "Trust and privacy" },
      },
      {
        question: "Can I manage more than one yacht?",
        answer:
          "Yes. Every yacht keeps its own crew, documents and checklists, and you change between them under My yachts.",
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
    text: "Ekibiniz, kontrol listeleri, belgeler ve IMO mürettebat listesi her yat için bir arada. Kaptanlar, yat sahipleri ve yat yönetimleri için.",
    signUp: "Hesap aç",
    myYachts: "Yatlarımı aç",
    myDeck: "Güvertem’i aç",
    parts: [
      {
        title: "Ekibiniz tek listede",
        text: "Crew ID veya e-postayla davet edin. Kabul eden kişinin pozisyonunu, iletişim bilgilerini ve belgelerinin ne zaman dolacağını görürsünüz.",
      },
      {
        title: "Kendiliğinden yenilenen kontrol listeleri",
        text: "Görevleri yazın, listeyi yattaki birine verin: bir kez ya da her gün, her hafta, her ay yeniden. Neyin yapıldığını fotoğraflarıyla görün.",
      },
      {
        title: "Hiçbir belgenin süresi gözden kaçmaz",
        text: "Yat evrakını, sigortayı ve sertifikaları burada saklayın. BlueDeck bir ay önce, bir hafta önce ve son gün hatırlatır. Ekibin neyi göreceğini siz seçersiniz.",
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
          "Evet. Herkes daveti kendi hesabıyla kabul eder; yatını ve görevlerini Güvertem sayfasında bulur.",
      },
      {
        question: "Buradaki bilgileri kim görür?",
        answer:
          "Yatı ekleyen hesap her şeyi görür. Mürettebat kendi kontrol listelerini ve ekiple paylaştığınız belgeleri görür. Başka hiç kimse bir şey görmez.",
        link: { href: "/trust", label: "Güven ve gizlilik" },
      },
      {
        question: "Birden fazla yatı yönetebilir miyim?",
        answer:
          "Evet. Her yatın ekibi, belgeleri ve kontrol listeleri ayrı durur; Yatlarım sayfasından birinden diğerine geçersiniz.",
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
  CrewPreview,
  ChecklistPreview,
  DocumentsPreview,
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
  const { href, label } = capabilities?.canManageYachts
    ? { href: "/yachts", label: c.myYachts }
    : capabilities?.worksOnBoard
      ? { href: "/crew/tasks", label: c.myDeck }
      : { href: "/signup?next=%2Fyachts", label: c.signUp };
  return (
    <ButtonLink href={href} tone="primary">
      {label}
    </ButtonLink>
  );
}
