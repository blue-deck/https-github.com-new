"use client";

import { ShipWheel, UsersRound } from "lucide-react";
import Image from "next/image";
import { useLanguage } from "../../components/LanguageProvider";
import {
  ClosingCall,
  Features,
  TextSection,
} from "../../components/site/blocks";
import { PublicPage } from "../../components/site/PublicPage";
import { ButtonLink } from "../../components/ui/Button";
import { aboutContent } from "./about-content";
import styles from "./about.module.css";

const icons = [ShipWheel, UsersRound];

export function AboutPage() {
  const { language } = useLanguage();
  const content = aboutContent[language];
  return (
    <PublicPage
      title={content.title.map((line) => (
        <span key={line} className={styles.line}>
          {line}{" "}
        </span>
      ))}
      intro={content.intro}
    >
      <div className={styles.photo}>
        <Image
          src="/media/about-yacht-hero-v1.webp"
          alt={content.photoAlt}
          fill
          sizes="(max-width: 1168px) calc(100vw - 32px), 1120px"
          preload
        />
      </div>
      <TextSection title={content.who.title}>
        <p>{content.who.text}</p>
      </TextSection>
      <TextSection title={content.servicesTitle}>
        <Features
          items={content.services.map(({ title, text, link, href }, index) => ({
            icon: icons[index],
            title,
            text,
            link: { href, label: link },
          }))}
        />
      </TextSection>
      <TextSection id="mission" title={content.mission.title}>
        <p>{content.mission.text}</p>
      </TextSection>
      <TextSection id="vision" title={content.vision.title}>
        <p>{content.vision.text}</p>
      </TextSection>
      <ClosingCall title={content.contact.title}>
        <ButtonLink href="/support" tone="primary">
          {content.contact.link}
        </ButtonLink>
      </ClosingCall>
    </PublicPage>
  );
}
