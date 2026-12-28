"use client";

import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "./LanguageProvider";

type BlueDeckLogoLinkProps = {
  href?: string;
  className?: string;
  imageClassName?: string;
  priority?: boolean;
};

type BlueDeckMarkProps = {
  className?: string;
  imageClassName?: string;
  priority?: boolean;
};

export function BlueDeckLogoLink({
  href = "/",
  className = "",
  imageClassName = "",
  priority = false,
}: BlueDeckLogoLinkProps) {
  const { language } = useLanguage();
  return (
    <Link
      href={href}
      aria-label={language === "tr" ? "BlueDeck ana sayfası" : "BlueDeck home"}
      className={`bd-focus inline-flex items-center overflow-hidden bg-transparent ${className}`}
    >
      <Image
        src="/bluedeck-logo-wide-premium-transparent.png"
        alt="BlueDeck"
        width={1560}
        height={300}
        preload={priority}
        className={`h-full w-full object-contain ${imageClassName}`}
      />
    </Link>
  );
}

export function BlueDeckMark({
  className = "",
  imageClassName = "",
  priority = false,
}: BlueDeckMarkProps) {
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden bg-transparent ${className}`}
    >
      <Image
        src="/bluedeck-logo-mark.png"
        alt="BlueDeck"
        width={1024}
        height={1024}
        preload={priority}
        className={`h-full w-full object-contain ${imageClassName}`}
      />
    </span>
  );
}
