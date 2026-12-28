"use client";

import { useParams } from "next/navigation";
import { Page, PageHeader } from "../../../../components/ui/Page";
import { Loading } from "../../../../components/ui/State";
import { useMemberData } from "../../../../lib/memberApi";
import { useLanguage } from "../../../../components/LanguageProvider";
import { YachtProblem } from "../YachtProblem";
import ImoCrewListEditor from "./ImoCrewListEditor";
import type { LoadedCrewList } from "./useSavedCrewList";

export function ImoCrewListPage() {
  const yachtId = String(useParams()?.id || "");
  const { language } = useLanguage();
  const path = `/api/yachts/${yachtId}/imo-crew-list`;
  const { data, error, reload, change } = useMemberData<LoadedCrewList>(path);

  if (!data) {
    return (
      <Page width="full" busy={!error}>
        {error ? (
          <YachtProblem error={error} onRetry={() => void reload()} />
        ) : (
          <>
            <PageHeader
              title={
                language === "tr" ? "IMO mürettebat listesi" : "IMO crew list"
              }
              back={{
                href: `/yachts/${yachtId}`,
                label: language === "tr" ? "Yat" : "Yacht",
              }}
            />
            <Loading rows={7} />
          </>
        )}
      </Page>
    );
  }

  return (
    <ImoCrewListEditor
      key={yachtId}
      yachtId={yachtId}
      path={path}
      loaded={data}
      onSaved={(draft, revision) =>
        change((list) => ({ ...list, saved: draft, revision }))
      }
      onReload={() => void reload()}
    />
  );
}
