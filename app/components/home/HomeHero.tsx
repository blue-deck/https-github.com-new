"use client";

import { getImageProps } from "next/image";
import { useSignedInUser } from "../../lib/signedInUser";
import { useLanguage } from "../LanguageProvider";
import { ButtonLink } from "../ui/Button";
import styles from "./home.module.css";

const copy = {
  en: {
    title: ["Your yacht.", "Your crew.", "Your BlueDeck."],
    intro: [
      "The operations system for yachts.",
      "Keep life onboard connected.",
    ],
    signUp: "Create account",
    features: "See the features",
    dashboard: "Open my dashboard",
    messages: "Messages",
  },
  tr: {
    title: ["Yatın.", "Ekibin.", "Senin BlueDeck’in."],
    intro: [
      "Yatlar için operasyon sistemi.",
      "Teknedeki yaşamı birbirine bağla.",
    ],
    signUp: "Hesap aç",
    features: "Özellikleri gör",
    dashboard: "Panelimi aç",
    messages: "Mesajlar",
  },
};

// The yacht lies beside the words, and on phones below them. A device only
// loads the picture it shows.
const picture = { alt: "", sizes: "100vw", fill: true } as const;
const { srcSet: beside } = getImageProps({
  ...picture,
  src: "/media/bluedeck-signature-panorama-v1.webp",
}).props;
const { props: below } = getImageProps({
  ...picture,
  src: "/media/bluedeck-mobile-cinematic-v1.webp",
  loading: "eager",
  fetchPriority: "high",
});

export function HomeHero() {
  const c = copy[useLanguage().language];
  return (
    <section className={styles.hero} data-on-dark>
      <picture>
        <source media="(min-width: 768px)" srcSet={beside} sizes="100vw" />
        <img {...below} alt="" className={styles.yacht} style={undefined} />
      </picture>
      <Wave />
      <div className={styles.heroContent}>
        <h1 className={styles.title}>
          {c.title.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </h1>
        <p className={styles.intro}>
          {c.intro.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </p>
        <Begin />
      </div>
    </section>
  );
}

/**
 * The way in. Only the browser knows who looks at the page: until it is asked,
 * both ways are there and the style sheet shows the right one.
 */
function Begin() {
  const c = copy[useLanguage().language];
  const user = useSignedInUser();
  const ways = [
    {
      only: "visitor",
      here: user !== null && !user,
      links: [
        { href: "/signup", label: c.signUp },
        { href: "/features", label: c.features },
      ],
    },
    {
      only: "member",
      here: Boolean(user),
      links: [
        { href: "/dashboard", label: c.dashboard },
        { href: "/messages", label: c.messages },
      ],
    },
  ];
  return ways
    .filter(({ here }) => user === null || here)
    .map(({ only, links }) => (
      <div
        key={only}
        className={styles.begin}
        data-only={user === null ? only : undefined}
      >
        {links.map(({ href, label }, index) => (
          <ButtonLink
            key={href}
            href={href}
            tone={index ? "secondary" : "primary"}
          >
            {label}
          </ButtonLink>
        ))}
      </div>
    ));
}

/** The metal line between the navy and the sea. */
function Wave() {
  const beside = "M-12 802C495 772 678 586 800 362C920 142 1022 18 1230-6";
  const below = "M-6 6Q400 212 806 6";
  return (
    <>
      <svg
        className={styles.waveBeside}
        viewBox="0 0 1600 800"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient
            id="home-wave-blue"
            gradientUnits="userSpaceOnUse"
            x1="1150"
            y1="0"
            x2="100"
            y2="800"
          >
            <stop offset="0" stopColor="#0b4ea8" />
            <stop offset="0.3" stopColor="#0a7cf0" />
            <stop offset="0.55" stopColor="#0756ae" />
            <stop offset="0.85" stopColor="#1180f2" />
            <stop offset="1" stopColor="#0a4fa3" />
          </linearGradient>
          <linearGradient
            id="home-wave-silver"
            gradientUnits="userSpaceOnUse"
            x1="1150"
            y1="0"
            x2="100"
            y2="800"
          >
            <stop offset="0" stopColor="#8fa4bd" />
            <stop offset="0.22" stopColor="#fff" />
            <stop offset="0.45" stopColor="#c3cedb" />
            <stop offset="0.62" stopColor="#8b98a8" />
            <stop offset="0.85" stopColor="#f2f6fa" />
            <stop offset="1" stopColor="#8fa4bd" />
          </linearGradient>
        </defs>
        <path className={styles.navy} d={`${beside}H-12Z`} />
        <path
          fill="url(#home-wave-blue)"
          d={`${beside}L1231 0C1027 48 950 158 808 366C692 595 498 802-12 810Z`}
        />
        <path
          fill="url(#home-wave-silver)"
          d={`${beside}L1230-3C1024 24 927 146 805 365C684 590 496 779-12 804Z`}
        />
      </svg>
      <svg
        className={styles.waveBelow}
        viewBox="0 0 800 120"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path className={styles.navy} d={`${below}V122H-6Z`} />
        <path fill="none" stroke="#0a6ad4" strokeWidth="9" d={below} />
        <path fill="none" stroke="#dbe6f2" strokeWidth="3" d={below} />
      </svg>
    </>
  );
}
