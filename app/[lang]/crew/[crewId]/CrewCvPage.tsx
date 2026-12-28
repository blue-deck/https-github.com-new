"use client";

import { Camera, Download, FileX2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { areas } from "../../../components/site/areas";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { Card, CardBody } from "../../../components/ui/Card";
import { Segments } from "../../../components/ui/Form";
import { BackLink, Page } from "../../../components/ui/Page";
import { PhotoGrid } from "../../../components/ui/Photos";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { useAccountAccess } from "../../../lib/accountAccess";
import { noteBrowserError } from "../../../lib/browserErrors";
import { cvOpenedFrom } from "../../../lib/crewCvClient";
import type { CrewCv } from "../../../lib/crewProfile";
import { notify } from "../../../lib/feedback";
import { languages, type Language } from "../../../lib/languages";
import { offerReload } from "../../../lib/missingPart";
import { cvContent } from "./cvContent";
import { CvSheet } from "./CvSheet";
import styles from "./cv.module.css";
import { useCrewCv } from "./useCrewCv";

const copy = {
  en: {
    application: "Application",
    profile: "Profile",
    photos: "Photos",
    count: (photos: number) => (photos === 1 ? "1 photo" : `${photos} photos`),
    language: "Language of the CV",
    pdf: "Save as PDF",
    pdfFailed:
      "The PDF could not be made. Check your connection and try again.",
    goneTitle: "This CV is not available",
    goneText: "The person may have closed their profile.",
  },
  tr: {
    application: "Başvuru",
    profile: "Profil",
    photos: "Fotoğraflar",
    count: (photos: number) => `${photos} fotoğraf`,
    language: "CV’nin dili",
    pdf: "PDF indir",
    pdfFailed: "PDF hazırlanamadı. Bağlantınızı kontrol edip yeniden deneyin.",
    goneTitle: "Bu CV açılamıyor",
    goneText: "Kişi profilini kapatmış olabilir.",
  },
};

const nothingToFollow = () => () => undefined;

/** The page this CV was opened from. A link from elsewhere has none. */
function useWayBack(crewId: string) {
  const { language } = useLanguage();
  const c = copy[language];
  const { capabilities } = useAccountAccess();
  const page = useSyncExternalStore(
    nothingToFollow,
    () => cvOpenedFrom(crewId),
    () => "",
  );
  if (page.startsWith("/hiring/")) return { href: page, label: c.application };
  if (page.startsWith("/find-crew/")) return { href: page, label: c.profile };
  const own = capabilities?.crewId.toUpperCase() === crewId.toUpperCase();
  const { href, [language]: label } = own ? areas.profile : areas.crew;
  return { href, label };
}

/** The CV of a crew member with all their photos below it. */
export function CrewCvPage({ crewId }: { crewId: string }) {
  const c = copy[useLanguage().language];
  const { cv, problem, retry } = useCrewCv(crewId);
  const wayBack = useWayBack(crewId);
  return (
    <Page busy={!cv && !problem}>
      <div className={styles.page}>
        {cv ? (
          <OpenedCv cv={cv} wayBack={wayBack} />
        ) : (
          <>
            <BackLink {...wayBack} />
            {problem === "gone" ? (
              <EmptyState level={1} icon={FileX2} title={c.goneTitle}>
                {c.goneText}
              </EmptyState>
            ) : problem ? (
              <ErrorState onRetry={retry} />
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
  wayBack,
}: {
  cv: CrewCv;
  wayBack: { href: string; label: string };
}) {
  const { language: own } = useLanguage();
  const c = copy[own];
  // Whoever gets the CV may speak another language than whoever sends it.
  const [chosen, setChosen] = useState<Language | null>(null);
  const [makingPdf, setMakingPdf] = useState(false);
  const language = chosen || own;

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
        <BackLink {...wayBack} />
        {cv.photos.length ? (
          <ButtonLink href="#photos" tone="quiet" size="small" icon={Camera}>
            {c.count(cv.photos.length)}
          </ButtonLink>
        ) : null}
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
      <CvSheet content={cvContent(cv, language)} language={language} />
      {cv.photos.length ? (
        <div id="photos" tabIndex={-1} className={styles.photos}>
          <Card title={c.photos}>
            <CardBody>
              <PhotoGrid links={cv.photos} />
            </CardBody>
          </Card>
        </div>
      ) : null}
    </>
  );
}
