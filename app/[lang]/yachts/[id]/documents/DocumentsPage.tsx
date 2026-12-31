"use client";

import { FileText, FolderOpen, Plus } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { ExpiryPill } from "../../../../components/ExpiryPill";
import { Button } from "../../../../components/ui/Button";
import { Card, Row, Rows } from "../../../../components/ui/Card";
import { SearchInput } from "../../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../components/ui/State";
import { expiryState, sortByExpiry } from "../../../../lib/expiryAlerts";
import { refreshMemberData, useMemberData } from "../../../../lib/memberApi";
import { searchText } from "../../../../lib/searchText";
import {
  documentCategoryLabel,
  type YachtDocument,
} from "../../../../lib/yachtDocuments";
import { YachtProblem } from "../YachtProblem";
import { DocumentDialog } from "./DocumentDialog";

const copy = {
  en: {
    title: "Documents",
    yacht: "Yacht",
    add: "Add document",
    shared: "Shown to the crew",
    emptyTitle: "No documents yet",
    emptyText:
      "Keep certificates, insurance and manuals here. Enter an expiry date and BlueDeck reminds you in time.",
    search: "Search documents",
    nothing: "No document matches your search.",
    crewEmptyTitle: "Nothing is shared yet",
    crewEmptyText:
      "When the captain shares a document with the crew, you open it here.",
    fileMissing: "This file cannot be opened. Please tell your captain.",
  },
  tr: {
    title: "Belgeler",
    yacht: "Yat",
    add: "Belge ekle",
    shared: "Ekip görüyor",
    emptyTitle: "Henüz belge yok",
    emptyText:
      "Sertifika, sigorta ve kılavuzları burada tutun. Geçerlilik tarihini girin, BlueDeck zamanında hatırlatsın.",
    search: "Belge ara",
    nothing: "Aramanıza uyan belge yok.",
    crewEmptyTitle: "Henüz paylaşılan belge yok",
    crewEmptyText: "Kaptan ekiple bir belge paylaştığında buradan açarsınız.",
    fileMissing: "Bu dosya açılamıyor. Lütfen kaptanınıza bildirin.",
  },
} as const;

const searchFrom = 8;
const expiryTones = {
  none: "info",
  soon: "warning",
  expired: "danger",
} as const;

type YachtDocuments = {
  yacht: { id: string; name: string };
  isCaptain: boolean;
  documents: YachtDocument[];
};

export function DocumentsPage() {
  const yachtId = String(useParams()?.id || "");
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload, change } = useMemberData<YachtDocuments>(
    `/api/yachts/${yachtId}/documents`,
  );
  /** The document whose window is open, or a new one. */
  const [openId, setOpenId] = useState<string | "new" | null>(null);
  const [query, setQuery] = useState("");

  if (!data) {
    return (
      <Page width="narrow" busy={!error}>
        {error ? (
          <YachtProblem error={error} onRetry={() => void reload()} />
        ) : (
          <>
            <PageHeader
              title={c.title}
              back={{ href: `/yachts/${yachtId}`, label: c.yacht }}
            />
            <Loading />
          </>
        )}
      </Page>
    );
  }

  /** Shows it at once, also when the list cannot be loaded again just now. */
  function changeOpened(
    update: (document: YachtDocument) => YachtDocument | null,
  ) {
    change((current) => ({
      ...current,
      documents: current.documents.flatMap((document) =>
        document.id === openId ? update(document) || [] : document,
      ),
    }));
    refreshMemberData(`/api/yachts/${yachtId}`);
  }

  const { isCaptain } = data;
  const opened = data.documents.find(({ id }) => id === openId) || null;
  const addButton = isCaptain ? (
    <Button tone="primary" icon={Plus} onClick={() => setOpenId("new")}>
      {c.add}
    </Button>
  ) : null;
  const wanted = searchText(query);
  const shown = sortByExpiry(data.documents).filter((document) =>
    [
      document.title,
      document.fileName,
      documentCategoryLabel(document.category, language),
    ].some((text) => searchText(text).includes(wanted)),
  );

  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        back={{ href: `/yachts/${yachtId}`, label: data.yacht.name || c.yacht }}
        actions={data.documents.length ? addButton : null}
      />
      {data.documents.length ? (
        <Stack>
          {data.documents.length > searchFrom || query ? (
            <SearchInput label={c.search} value={query} onChange={setQuery} />
          ) : null}
          {shown.length ? (
            <Card>
              <Rows>
                {shown.map((document) => (
                  <Row
                    key={document.id}
                    icon={FileText}
                    tone={expiryTones[expiryState(document.expiryDate)]}
                    title={document.title}
                    detail={[
                      documentCategoryLabel(document.category, language),
                      !isCaptain
                        ? document.url
                          ? ""
                          : c.fileMissing
                        : document.shared
                          ? c.shared
                          : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    trailing={<ExpiryPill date={document.expiryDate} />}
                    // The captain opens the window about it, the crew the file.
                    {...(isCaptain
                      ? { onClick: () => setOpenId(document.id) }
                      : { file: document.url })}
                  />
                ))}
              </Rows>
            </Card>
          ) : (
            <p>{c.nothing}</p>
          )}
        </Stack>
      ) : (
        <EmptyState
          icon={FolderOpen}
          title={isCaptain ? c.emptyTitle : c.crewEmptyTitle}
          action={addButton}
        >
          {isCaptain ? c.emptyText : c.crewEmptyText}
        </EmptyState>
      )}
      {opened || openId === "new" ? (
        <DocumentDialog
          yachtId={yachtId}
          document={opened}
          onClose={() => setOpenId(null)}
          onChanged={(details) =>
            changeOpened((document) => ({ ...document, ...details }))
          }
          onRemoved={() => changeOpened(() => null)}
        />
      ) : null}
    </Page>
  );
}
