"use client";

import { ArrowRight, LockKeyhole, ShieldCheck, UsersRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BlogCards } from "../../[lang]/blog/BlogCards";
import type { GuideSummary } from "../../[lang]/blog/_components/guide-index";
import { JobCard } from "../../[lang]/jobs/JobCard";
import { useAccountAccess } from "../../lib/accountAccess";
import type { PublicJobCard } from "../../lib/jobPosts";
import type { Language } from "../../lib/languages";
import { useMemberData } from "../../lib/memberApi";
import { useLanguage } from "../LanguageProvider";
import { ClosingCall } from "../site/blocks";
import { ChecklistPreview } from "../site/previews";
import { SiteFooter } from "../site/SiteFooter";
import { ButtonLink } from "../ui/Button";
import { PageMotion } from "../ui/PageMotion";
import { HomeHero } from "./HomeHero";
import styles from "./home.module.css";

const copy = {
  en: {
    jobs: "New jobs",
    allJobs: "All jobs",
    crew: {
      title: "Your next chapter at sea.",
      text: "Bring your experience and availability together. Find the role that fits.",
      picture:
        "A white superyacht cruising across the sparkling blue Mediterranean Sea",
      create: "Create your crew profile",
      open: "Open my profile",
      look: "See the jobs",
    },
    hiring: {
      title: "Find your professionals.",
      text: "Find experienced crew, publish roles and manage applications in one place.",
      picture:
        "Five professional yacht crew members together on deck in white and navy uniforms",
      create: "Create a job post",
      look: "See the crew",
    },
    yacht: {
      title: "Manage your own yacht.",
      text: "Crew, checklists, documents and the daily work on board in one place.",
      open: "Explore Yacht-OS",
    },
    posts: "From the blog",
    allPosts: "All articles",
    trust: [
      {
        title: "Discover professional crew",
        text: "Selected profile details help you find the right fit.",
      },
      {
        title: "Private details stay protected",
        text: "Full names, contact details and private documents remain protected.",
      },
      {
        title: "Access follows your role",
        text: "Everybody only sees what their account is meant for.",
      },
    ],
    trustTitle: "Trust and privacy",
    more: "How we protect your data",
    start: "If you’re ready, let’s get started.",
    startText: "Your BlueDeck account is open in a minute.",
    signUp: "Create account",
  },
  tr: {
    jobs: "Yeni ilanlar",
    allJobs: "Bütün ilanlar",
    crew: {
      title: "Denizde yeni bir başlangıç.",
      text: "Deneyiminizi ve müsaitliğinizi bir araya getirin. Size uygun pozisyonu bulun.",
      picture:
        "Akdeniz’in parıldayan mavi sularında seyreden beyaz bir süperyat",
      create: "Mürettebat profilini oluştur",
      open: "Profilimi aç",
      look: "İlanlara bak",
    },
    hiring: {
      title: "Profesyonel ekibinizi bulun.",
      text: "Deneyimli mürettebatı bulun, ilan yayınlayın ve başvuruları tek yerden yönetin.",
      picture:
        "Beyaz ve lacivert üniformalarıyla güvertede bir araya gelen beş profesyonel yat çalışanı",
      create: "İş ilanı oluştur",
      look: "Mürettebata bak",
    },
    yacht: {
      title: "Kendi yatınızı yönetin.",
      text: "Mürettebat, kontrol listeleri, belgeler ve teknedeki günlük işler tek yerde.",
      open: "Yacht-OS’u keşfet",
    },
    posts: "Blogdan",
    allPosts: "Bütün yazılar",
    trust: [
      {
        title: "Profesyonel mürettebat keşfi",
        text: "Seçili profil bilgileri, uygun adayları bulmanıza yardımcı olur.",
      },
      {
        title: "Özel bilgiler korumalı kalır",
        text: "Tam adlar, iletişim bilgileri ve özel belgeler koruma altındadır.",
      },
      {
        title: "Rolünüze uygun erişim",
        text: "Herkes yalnızca hesabının gerektirdiğini görür.",
      },
    ],
    trustTitle: "Güven ve gizlilik",
    more: "Verilerinizi nasıl koruyoruz",
    start: "Eğer hazırsan, başlayalım.",
    startText: "BlueDeck hesabınız bir dakikada açılır.",
    signUp: "Hesap aç",
  },
};

const trustIcons = [UsersRound, LockKeyhole, ShieldCheck];

export function HomePage({
  jobs,
  posts,
  displayFont,
}: {
  jobs: PublicJobCard[];
  posts: Record<Language, GuideSummary[]>;
  /** The class that brings the font of the headline. */
  displayFont?: string;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <PageMotion>
      <main id="main-content" data-i18n-ignore className={displayFont}>
        <HomeHero />
        <div className={styles.sections}>
          <NewJobs jobs={jobs} />
          <Ways />
          <section className={styles.yachtOs} data-on-dark>
            <div>
              <h2>{c.yacht.title}</h2>
              <p>{c.yacht.text}</p>
              <ButtonLink href="/yacht-os" tone="primary">
                {c.yacht.open}
              </ButtonLink>
            </div>
            <ChecklistPreview />
          </section>
          {posts[language].length ? (
            <Section title={c.posts} href="/blog" more={c.allPosts}>
              <BlogCards posts={posts[language]} />
            </Section>
          ) : null}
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
  href: string;
  more: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className={styles.head}>
        <h2>{title}</h2>
        <Link href={href}>
          {more}
          <ArrowRight aria-hidden />
        </Link>
      </div>
      {children}
    </section>
  );
}

function NewJobs({ jobs }: { jobs: PublicJobCard[] }) {
  const c = copy[useLanguage().language];
  const { capabilities } = useAccountAccess();
  // Whoever blocks somebody also does not see their job posts.
  const own = useMemberData<{ jobs: PublicJobCard[] }>(
    capabilities?.blocksPeople ? "/api/jobs" : null,
  );
  const shown = capabilities?.blocksPeople
    ? (own.data?.jobs.slice(0, 3) ?? [])
    : jobs;
  if (!shown.length) return null;
  return (
    <Section title={c.jobs} href="/jobs" more={c.allJobs}>
      <ul className={styles.jobs}>
        {shown.map((job) => (
          <li key={job.id}>
            <JobCard job={job} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** The two reasons to be here: looking for work, and looking for crew. */
function Ways() {
  const c = copy[useLanguage().language];
  const { status, capabilities } = useAccountAccess();
  const member = status === "ready" ? capabilities : null;
  const crew = !member
    ? { href: "/signup/crew", label: c.crew.create }
    : member.canUseCrewWorkspace
      ? { href: "/profile", label: c.crew.open }
      : { href: "/jobs", label: c.crew.look };
  const hiring = !member
    ? { href: "/signup?next=%2Fhiring", label: c.hiring.create }
    : member.canPostJobs
      ? { href: "/hiring/jobs/new", label: c.hiring.create }
      : { href: "/find-crew", label: c.hiring.look };
  return (
    <div className={styles.ways}>
      {[
        { ...c.crew, ...crew, file: "home-yacht-careers-v3" },
        { ...c.hiring, ...hiring, file: "home-crew-professionals-v3" },
      ].map(({ title, text, picture, href, label, file }) => (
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
            <ButtonLink href={href} tone="primary">
              {label}
            </ButtonLink>
          </div>
        </section>
      ))}
    </div>
  );
}
