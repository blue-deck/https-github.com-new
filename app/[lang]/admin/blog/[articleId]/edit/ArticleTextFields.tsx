"use client";

import { useState } from "react";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { areas } from "../../../../../components/site/areas";
import { Card, CardBody } from "../../../../../components/ui/Card";
import {
  Field,
  Fields,
  MoreFields,
  type FieldControl,
} from "../../../../../components/ui/Form";
import { blogHref } from "../../../../../lib/blog";
import { blogLimits, blogSlug } from "../../../../../lib/blogDocument";
import type { ArticleTextForm } from "../../../../../lib/blogForm";
import type { Language } from "../../../../../lib/languages";
import { SectionFields } from "./SectionFields";

const copy = {
  en: {
    begin: "Title and introduction",
    title: "Title",
    description: "Short description",
    descriptionHint:
      "One or two sentences. They also stand in the list of articles.",
    takeaway: "Highlighted thought",
    takeawayHint: "Stands out above the text.",
    search: "Address and look on Google",
    address: "Address of the article",
    addressFixed: "Readers know this address, so it stays as it is.",
    seoTitle: "Title on Google",
    seoTitleHint: "Without it, the title of the article is shown.",
    seoDescription: "Description on Google",
    seoDescriptionHint: "Without it, the short description is shown.",
    imageAlt: "What does the cover show?",
    imageAltHint: "Read aloud to people who cannot see the photo.",
    end: "End of the article",
    checklist: "Checklist",
    checklistHint: "One line for each item.",
    button: "Button",
    buttonHint: "Leads readers to a page of BlueDeck.",
    noButton: "No button",
    buttonTitle: "Heading above the button",
    buttonText: "Text above the button",
    buttonLabel: "Label of the button",
    signup: "Create account",
  },
  tr: {
    begin: "Başlık ve giriş",
    title: "Başlık",
    description: "Kısa açıklama",
    descriptionHint: "Bir iki cümle. Yazı listesinde de görünür.",
    takeaway: "Öne çıkan cümle",
    takeawayHint: "Metnin başında vurgulu durur.",
    search: "Adres ve Google’da görünüm",
    address: "Yazının adresi",
    addressFixed: "Okuyucular bu adresi biliyor; bu yüzden artık değişmez.",
    seoTitle: "Google’da başlık",
    seoTitleHint: "Boş bırakırsanız yazının başlığı görünür.",
    seoDescription: "Google’da açıklama",
    seoDescriptionHint: "Boş bırakırsanız kısa açıklama görünür.",
    imageAlt: "Kapakta ne görünüyor?",
    imageAltHint: "Fotoğrafı göremeyenlere sesli okunur.",
    end: "Yazının sonu",
    checklist: "Kontrol listesi",
    checklistHint: "Her satıra bir madde yazın.",
    button: "Düğme",
    buttonHint: "Okuyucuyu BlueDeck’in bir sayfasına götürür.",
    noButton: "Düğme yok",
    buttonTitle: "Düğmenin üstündeki başlık",
    buttonText: "Düğmenin üstündeki metin",
    buttonLabel: "Düğmenin yazısı",
    signup: "Hesap aç",
  },
} as const;

const { jobs, crew, yachtOs, profile, support } = areas;

/** The words of an article in one of its languages. */
export function ArticleTextFields({
  language: written,
  text,
  address,
  onChange,
}: {
  /** In which language the article is written here. */
  language: Language;
  text: ArticleTextForm;
  /** The same in both languages. */
  address: { slug: string; fixed: boolean; onChange: (slug: string) => void };
  onChange: (change: Partial<ArticleTextForm>) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [more, setMore] = useState(false);
  const targets: { href: string; name: string }[] = [
    ...[jobs, crew, yachtOs, profile, support].map((area) => ({
      href: area.href,
      name: area[language],
    })),
    { href: "/signup", name: c.signup },
  ];
  // An article may lead somewhere else, and keeps doing so.
  if (text.ctaHref && !targets.some(({ href }) => href === text.ctaHref)) {
    targets.push({ href: text.ctaHref, name: text.ctaHref });
  }

  type Words = Exclude<keyof ArticleTextForm, "sections">;
  const words = (key: Words, control: FieldControl) => ({
    ...control,
    lang: written,
    value: text[key],
    maxLength: blogLimits[key],
    onChange: (event: { target: { value: string } }) =>
      onChange({ [key]: event.target.value }),
  });

  return (
    <>
      <Card title={c.begin}>
        <CardBody>
          <Fields>
            <Field label={c.title}>
              {(control) => (
                <input {...words("title", control)} autoComplete="off" />
              )}
            </Field>
            <Field label={c.description} hint={c.descriptionHint}>
              {(control) => (
                <textarea {...words("description", control)} rows={3} />
              )}
            </Field>
            <Field label={c.takeaway} hint={c.takeawayHint} optional>
              {(control) => (
                <textarea {...words("takeaway", control)} rows={3} />
              )}
            </Field>
            <MoreFields label={c.search} open={more} onToggle={setMore}>
              <Field
                label={c.address}
                hint={
                  address.fixed
                    ? c.addressFixed
                    : `bluedeck.app${blogHref(blogSlug(address.slug))}`
                }
              >
                {(control) => (
                  <input
                    {...control}
                    value={address.slug}
                    maxLength={blogLimits.slug}
                    disabled={address.fixed}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    onChange={(event) => address.onChange(event.target.value)}
                    onBlur={() => address.onChange(blogSlug(address.slug))}
                  />
                )}
              </Field>
              <Field label={c.seoTitle} hint={c.seoTitleHint} optional>
                {(control) => (
                  <input {...words("seoTitle", control)} autoComplete="off" />
                )}
              </Field>
              <Field
                label={c.seoDescription}
                hint={c.seoDescriptionHint}
                optional
              >
                {(control) => (
                  <textarea {...words("seoDescription", control)} rows={2} />
                )}
              </Field>
              <Field label={c.imageAlt} hint={c.imageAltHint} optional>
                {(control) => (
                  <input {...words("imageAlt", control)} autoComplete="off" />
                )}
              </Field>
            </MoreFields>
          </Fields>
        </CardBody>
      </Card>

      <SectionFields
        written={written}
        sections={text.sections}
        onChange={(sections) => onChange({ sections })}
      />

      <Card title={c.end}>
        <CardBody>
          <Fields>
            <Field label={c.checklist} hint={c.checklistHint} optional>
              {(control) => (
                <textarea {...words("checklist", control)} rows={4} />
              )}
            </Field>
            <Field label={c.button} hint={c.buttonHint}>
              {(control) => (
                <select
                  {...control}
                  value={text.ctaHref}
                  onChange={(event) =>
                    onChange({ ctaHref: event.target.value })
                  }
                >
                  <option value="">{c.noButton}</option>
                  {targets.map(({ href, name }) => (
                    <option key={href} value={href}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {text.ctaHref ? (
              <>
                <Field label={c.buttonTitle}>
                  {(control) => (
                    <input {...words("ctaTitle", control)} autoComplete="off" />
                  )}
                </Field>
                <Field label={c.buttonText} optional>
                  {(control) => (
                    <textarea {...words("ctaDescription", control)} rows={2} />
                  )}
                </Field>
                <Field label={c.buttonLabel}>
                  {(control) => (
                    <input {...words("ctaLabel", control)} autoComplete="off" />
                  )}
                </Field>
              </>
            ) : null}
          </Fields>
        </CardBody>
      </Card>
    </>
  );
}
