"use client";

import { Camera, FileX2 } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { areas } from "../../../components/site/areas";
import { ButtonLink } from "../../../components/ui/Button";
import { Card, CardBody } from "../../../components/ui/Card";
import { BackLink, Page } from "../../../components/ui/Page";
import { PhotoGrid } from "../../../components/ui/Photos";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { useAccountAccess } from "../../../lib/accountAccess";
import { cvOpenedFrom } from "../../../lib/crewCvClient";
import { CrewCvDocument } from "./CrewCvDocument";
import styles from "./cv.module.css";
import { useCrewCv } from "./useCrewCv";

const copy = {
  en: {
    application: "Application",
    profile: "Profile",
    photos: "Photos",
    count: (photos: number) => (photos === 1 ? "1 photo" : `${photos} photos`),
    goneTitle: "This CV is not available",
    goneText: "The person may have closed their profile.",
  },
  tr: {
    application: "Başvuru",
    profile: "Profil",
    photos: "Fotoğraflar",
    count: (photos: number) => `${photos} fotoğraf`,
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
  const photos = cv?.photos ?? [];
  return (
    <Page translated={false} busy={!cv && !problem}>
      <div className={styles.sheet}>
        <div className={styles.bar} data-i18n-ignore>
          <BackLink {...wayBack} />
          {photos.length ? (
            <ButtonLink href="#photos" size="small" icon={Camera}>
              {c.count(photos.length)}
            </ButtonLink>
          ) : null}
        </div>
        {cv ? (
          <CrewCvDocument cv={cv} />
        ) : (
          <div data-i18n-ignore>
            {problem === "gone" ? (
              <EmptyState level={1} icon={FileX2} title={c.goneTitle}>
                {c.goneText}
              </EmptyState>
            ) : problem ? (
              <ErrorState onRetry={retry} />
            ) : (
              <Loading rows={8} />
            )}
          </div>
        )}
        {photos.length ? (
          <div
            id="photos"
            tabIndex={-1}
            className={styles.photos}
            data-i18n-ignore
          >
            <Card title={c.photos}>
              <CardBody>
                <PhotoGrid links={photos} />
              </CardBody>
            </Card>
          </div>
        ) : null}
      </div>
    </Page>
  );
}
