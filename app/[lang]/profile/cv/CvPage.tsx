"use client";

import { Download, FileText } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { areas } from "../../../components/site/areas";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { Card, CardBody } from "../../../components/ui/Card";
import { Segments } from "../../../components/ui/Form";
import { BackLink, Page } from "../../../components/ui/Page";
import { PhotoGrid } from "../../../components/ui/Photos";
import {
  EmptyState,
  ErrorState,
  Loading,
  Note,
} from "../../../components/ui/State";
import { noteBrowserError } from "../../../lib/browserErrors";
import type { CrewCv } from "../../../lib/crewProfile";
import { failureText } from "../../../lib/failureText";
import { notify } from "../../../lib/feedback";
import { languages, type Language } from "../../../lib/languages";
import { useMemberData } from "../../../lib/memberApi";
import { offerReload } from "../../../lib/missingPart";
import { cvContent } from "./cvContent";
import { CvSheet } from "./CvSheet";
import styles from "./cv.module.css";

const copy = {
  en: {
    title: "My CV",
    language: "Language of the CV",
    pdf: "Save as PDF",
    emptyTitle: "Your CV is still empty",
    emptyText:
      "It is made from your profile: what you write there appears here at once.",
    fill: "Fill in my profile",
    pdfFailed:
      "The PDF could not be made. Check your connection and try again.",
    otherTitle: "CVs are for crew and captains",
    otherText: "With your account you run yachts.",
    dashboard: "Dashboard",
  },
  tr: {
    title: "CV’m",
    language: "CV’nin dili",
    pdf: "PDF indir",
    emptyTitle: "CV’niz henüz boş",
    emptyText:
      "CV’niz profilinizden oluşur; oraya yazdıklarınız burada hemen görünür.",
    fill: "Profilimi doldur",
    pdfFailed: "PDF hazırlanamadı. Bağlantınızı kontrol edip yeniden deneyin.",
    otherTitle: "CV, mürettebat ve kaptanlar içindir",
    otherText: "Bu hesapla yat yönetirsiniz.",
    dashboard: "Panel",
  },
} as const;

/** The CV as it will be read, with the PDF of it. */
export function CvPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ cv: CrewCv }>(
    "/api/crew/profile/cv",
  );
  const { href, [language]: label } = areas.profile;
  const back = { href, label };
  return (
    <Page busy={!data && !error}>
      <div className={styles.page}>
        {data ? (
          <OpenedCv cv={data.cv} back={back} />
        ) : (
          <>
            <BackLink {...back} />
            <h1 className="sr-only">{c.title}</h1>
            {error?.code === "crew_only" ? (
              <EmptyState
                icon={FileText}
                title={c.otherTitle}
                action={
                  <ButtonLink href="/dashboard" tone="primary">
                    {c.dashboard}
                  </ButtonLink>
                }
              >
                {c.otherText}
              </EmptyState>
            ) : error ? (
              <ErrorState
                message={failureText(error, language)}
                onRetry={() => void reload()}
              />
            ) : (
              <Loading rows={8} />
            )}
          </>
        )}
      </div>
    </Page>
  );
}

function OpenedCv({
  cv,
  back,
}: {
  cv: CrewCv;
  back: { href: string; label: string };
}) {
  const { language: own } = useLanguage();
  const c = copy[own];
  // Whoever gets the CV may speak another language than whoever sends it.
  const [chosen, setChosen] = useState<Language | null>(null);
  const [makingPdf, setMakingPdf] = useState(false);
  const language = chosen || own;
  const content = cvContent(cv, language);
  const { title, links } = content.photos;
  const isEmpty =
    !content.about.text &&
    !content.work.length &&
    !content.documents.items.length;

  async function savePdf() {
    setMakingPdf(true);
    try {
      // The PDF tools are large, so they only load when somebody needs them.
      const { saveCvPdf } = await import("./cvPdf");
      await saveCvPdf(cv, language);
    } catch (error) {
      if (offerReload(error)) return;
      noteBrowserError(error);
      notify.error(c.pdfFailed);
    } finally {
      setMakingPdf(false);
    }
  }

  return (
    <>
      <div className={styles.bar}>
        <BackLink {...back} />
        <Segments
          label={c.language}
          options={languages.map(({ code, name }) => ({
            value: code,
            label: name,
            lang: code,
          }))}
          value={language}
          onChange={setChosen}
        />
        <Button
          tone="primary"
          icon={Download}
          pending={makingPdf}
          onClick={() => void savePdf()}
        >
          {c.pdf}
        </Button>
      </div>
      {isEmpty ? (
        <div className={styles.empty}>
          <Note
            title={c.emptyTitle}
            actions={
              <ButtonLink href={back.href} tone="primary" size="small">
                {c.fill}
              </ButtonLink>
            }
          >
            {c.emptyText}
          </Note>
        </div>
      ) : null}
      <CvSheet content={content} language={language} />
      {links.length ? (
        <div className={styles.photos} lang={language}>
          <Card title={title}>
            <CardBody>
              <PhotoGrid links={links} />
            </CardBody>
          </Card>
        </div>
      ) : null}
    </>
  );
}
