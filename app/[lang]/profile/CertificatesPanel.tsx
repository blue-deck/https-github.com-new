"use client";

import { IdCard, Paperclip, Plus } from "lucide-react";
import { useState } from "react";
import { ExpiryPill } from "../../components/ExpiryPill";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Card, CardHint, Pill, Row, Rows } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/State";
import { useShowMore } from "../../components/ui/useShowMore";
import {
  maximumCvCertificates,
  type CrewCertificate,
} from "../../lib/crewCertificates";
import { translatePhrase } from "../../lib/i18n";
import { CertificateDialog } from "./CertificateDialog";

const copy = {
  en: {
    title: (count: number) => (count ? `Documents (${count})` : "Documents"),
    add: "Add",
    emptyTitle: "No documents yet",
    emptyText:
      "Add your passport, visas and certificates. BlueDeck reminds you before they expire.",
    addFirst: "Add document",
    onCv: "On your CV",
    notOnCv: "Not on your CV",
    file: "File added",
    noExpiry: "Does not expire",
    noDate: "No date",
    tooMany: `The first ${maximumCvCertificates} documents fit on the CV.`,
  },
  tr: {
    title: (count: number) => (count ? `Belgeler (${count})` : "Belgeler"),
    add: "Ekle",
    emptyTitle: "Henüz belge yok",
    emptyText:
      "Pasaportunuzu, vizelerinizi ve sertifikalarınızı ekleyin. BlueDeck süreleri dolmadan hatırlatır.",
    addFirst: "Belge ekle",
    onCv: "CV'nizde",
    notOnCv: "CV'nizde değil",
    file: "Dosyası var",
    noExpiry: "Süresi dolmaz",
    noDate: "Tarih yok",
    tooMany: `CV'ye ilk ${maximumCvCertificates} belge sığar.`,
  },
} as const;

/** The papers of a crew member: what they are, until when, and their file. */
export function CertificatesPanel({
  profileId,
  certificates,
  onChanged,
}: {
  profileId: string;
  /** In the order of the CV. */
  certificates: readonly CrewCertificate[];
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [open, setOpen] = useState<CrewCertificate | "new" | null>(null);
  const { shown, more } = useShowMore(certificates);
  const onCv = certificates.filter((item) => item.show_on_cv).length;

  return (
    <div data-i18n-ignore>
      <Card
        title={c.title(certificates.length)}
        actions={
          certificates.length ? (
            <Button
              tone="secondary"
              size="small"
              icon={Plus}
              onClick={() => setOpen("new")}
            >
              {c.add}
            </Button>
          ) : null
        }
      >
        {certificates.length ? (
          <>
            <Rows>
              {shown.map((certificate) => (
                <Row
                  key={certificate.id}
                  icon={certificate.has_file ? Paperclip : IdCard}
                  title={translatePhrase(certificate.document_type, language)}
                  detail={[
                    certificate.show_on_cv ? c.onCv : c.notOnCv,
                    certificate.has_file ? c.file : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  trailing={
                    certificate.no_expiry ? (
                      <Pill>{c.noExpiry}</Pill>
                    ) : certificate.expiry_date ? (
                      <ExpiryPill date={certificate.expiry_date} />
                    ) : (
                      <Pill>{c.noDate}</Pill>
                    )
                  }
                  onClick={() => setOpen(certificate)}
                />
              ))}
            </Rows>
            {more}
            {onCv > maximumCvCertificates ? (
              <CardHint>{c.tooMany}</CardHint>
            ) : null}
          </>
        ) : (
          <EmptyState
            icon={IdCard}
            title={c.emptyTitle}
            action={
              <Button tone="primary" icon={Plus} onClick={() => setOpen("new")}>
                {c.addFirst}
              </Button>
            }
          >
            {c.emptyText}
          </EmptyState>
        )}
      </Card>
      {open ? (
        <CertificateDialog
          key={open === "new" ? "new" : open.id}
          profileId={profileId}
          certificate={open === "new" ? null : open}
          onClose={() => setOpen(null)}
          onChanged={onChanged}
        />
      ) : null}
    </div>
  );
}
