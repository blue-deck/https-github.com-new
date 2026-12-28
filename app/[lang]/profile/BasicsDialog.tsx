"use client";

import { CountryField } from "../../components/CountryField";
import { FormDialog, textsFor } from "../../components/FormDialog";
import { useLanguage } from "../../components/LanguageProvider";
import { LocationField } from "../../components/LocationField";
import { PositionSelect } from "../../components/PositionSelect";
import { Field, FieldPair } from "../../components/ui/Form";
import { countryOptionFromNationalityValue } from "../../lib/countries";
import { crewProfileLimits, type CrewProfile } from "../../lib/crewProfile";
import { checkCrewProfile } from "../../lib/crewProfileRequest";
import { changeOwnProfile } from "../../lib/ownProfile";

const copy = {
  en: {
    title: "Basics",
    name: "Full name",
    position: "Position",
    location: "Location",
    nationality: "Nationality",
    phone: "Phone",
    phoneHint: "With the country code: +90\u00a0532\u00a0000\u00a000\u00a000",
    email: "E-mail",
    emailHint: "Shown on your CV. The one you log in with stays the same.",
    saved: "Your details were saved.",
    problems: {
      name: "Enter your full name.",
      position: "Choose your position.",
      location: "Enter a place.",
      nationality: "Choose a country from the list.",
      phone: "Check the number and its country code.",
      email: "Enter a valid e-mail address.",
    },
  },
  tr: {
    title: "Temel bilgiler",
    name: "Ad soyad",
    position: "Pozisyon",
    location: "Konum",
    nationality: "Uyruk",
    phone: "Telefon",
    phoneHint: "Ülke koduyla yazın: +90\u00a0532\u00a0000\u00a000\u00a000",
    email: "E-posta",
    emailHint: "CV’nizde görünür. Giriş e-postanız değişmez.",
    saved: "Bilgileriniz kaydedildi.",
    problems: {
      name: "Adınızı ve soyadınızı yazın.",
      position: "Pozisyonunuzu seçin.",
      location: "Bir yer yazın.",
      nationality: "Listeden bir ülke seçin.",
      phone: "Numarayı ve ülke kodunu kontrol edin.",
      email: "Geçerli bir e-posta adresi yazın.",
    },
  },
} as const;

/** Who somebody is and how to reach them. */
export function BasicsDialog({
  profile,
  onClose,
}: {
  profile: CrewProfile;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <FormDialog
      title={c.title}
      start={{
        name: profile.name,
        position: profile.position,
        location: profile.location,
        nationality:
          countryOptionFromNationalityValue(profile.nationality)?.code || "",
        phone: profile.phone,
        email: profile.email,
      }}
      check={(form) => textsFor(checkCrewProfile(form).problems, c.problems)}
      send={(_, changed) =>
        changeOwnProfile({ method: "PATCH", body: changed })
      }
      done={c.saved}
      onClose={onClose}
    >
      {({ form, set, problem, disabled }) => (
        <>
          <FieldPair>
            <Field label={c.name} error={problem("name")}>
              {(control) => (
                <input
                  {...control}
                  value={form.name}
                  maxLength={crewProfileLimits.name}
                  disabled={disabled}
                  autoComplete="name"
                  onChange={(event) => set("name", event.target.value)}
                />
              )}
            </Field>
            <Field label={c.position} error={problem("position")}>
              {(control) => (
                <PositionSelect
                  control={control}
                  value={form.position}
                  disabled={disabled}
                  onChange={(position) => set("position", position)}
                />
              )}
            </Field>
            <Field label={c.location} error={problem("location")}>
              {(control) => (
                <LocationField
                  control={control}
                  value={form.location}
                  disabled={disabled}
                  onChange={(location) => set("location", location)}
                />
              )}
            </Field>
            <Field label={c.nationality} error={problem("nationality")}>
              {(control) => (
                <CountryField
                  control={control}
                  value={form.nationality}
                  disabled={disabled}
                  onChange={(country) => set("nationality", country)}
                />
              )}
            </Field>
          </FieldPair>
          <FieldPair>
            <Field label={c.phone} hint={c.phoneHint} error={problem("phone")}>
              {(control) => (
                <input
                  {...control}
                  type="tel"
                  value={form.phone}
                  maxLength={crewProfileLimits.phone}
                  disabled={disabled}
                  autoComplete="tel"
                  onChange={(event) => set("phone", event.target.value)}
                />
              )}
            </Field>
            <Field label={c.email} hint={c.emailHint} error={problem("email")}>
              {(control) => (
                <input
                  {...control}
                  type="email"
                  value={form.email}
                  maxLength={crewProfileLimits.email}
                  disabled={disabled}
                  autoComplete="email"
                  onChange={(event) => set("email", event.target.value)}
                />
              )}
            </Field>
          </FieldPair>
        </>
      )}
    </FormDialog>
  );
}
