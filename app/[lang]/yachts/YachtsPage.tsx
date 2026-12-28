"use client";

import Image from "next/image";
import { ArrowRight, Pencil, Plus, Ship } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Page, PageHeader } from "../../components/ui/Page";
import { usePhoto } from "../../components/ui/Photo";
import { EmptyState, ErrorState, Loading } from "../../components/ui/State";
import {
  countryNameForLanguage,
  countryOptionFromCode,
} from "../../lib/countries";
import { notify } from "../../lib/feedback";
import { formatJobYachtType } from "../../lib/jobPosts";
import { useMemberData } from "../../lib/memberApi";
import { steadyLink } from "../../lib/steadyLinks";
import type { YachtWorkspaceCard } from "../../lib/yachtWorkspace";
import { YachtForm } from "./YachtForm";
import styles from "./yachts.module.css";

const copy = {
  en: {
    title: "My yachts",
    dashboard: "Dashboard",
    add: "Add yacht",
    edit: "Edit",
    open: "Open",
    type: "Type",
    model: "Model",
    crew: "Crew",
    flag: "Flag",
    members: "people",
    member: "person",
    missing: "Not added",
    noPhoto: "No photo yet",
    emptyTitle: "Add your first yacht",
    emptyHelp:
      "Then invite your crew, hand out checklists and keep the yacht documents in one place.",
    crewTitle: "This page is for yacht accounts",
    crewHelp:
      "Captains, owners and management companies add their yachts here. When a captain adds you to a yacht, you will find it in My Deck.",
    openMyDeck: "Open My Deck",
    created: "Yacht added.",
    updated: "Yacht details saved.",
  },
  tr: {
    title: "Yatlarım",
    dashboard: "Panel",
    add: "Yat ekle",
    edit: "Düzenle",
    open: "Aç",
    type: "Tür",
    model: "Model",
    crew: "Mürettebat",
    flag: "Bayrak",
    members: "kişi",
    member: "kişi",
    missing: "Eklenmedi",
    noPhoto: "Henüz fotoğraf yok",
    emptyTitle: "İlk yatınızı ekleyin",
    emptyHelp:
      "Sonra ekibinizi davet edin, kontrol listeleri verin ve yat belgelerini tek yerde tutun.",
    crewTitle: "Bu sayfa yat hesapları içindir",
    crewHelp:
      "Kaptanlar, yat sahipleri ve yönetim şirketleri yatlarını buraya ekler. Bir kaptan sizi yata eklediğinde yatı My Deck sayfasında bulursunuz.",
    openMyDeck: "My Deck’i aç",
    created: "Yat eklendi.",
    updated: "Yat bilgileri kaydedildi.",
  },
} as const;

type YachtList = { yachts: YachtWorkspaceCard[]; canAddYacht: boolean };

export function YachtsPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, loading, old, reload, change } =
    useMemberData<YachtList>("/api/yachts");
  const [editor, setEditor] = useState<YachtWorkspaceCard | "new" | null>(null);

  function saved(yacht: YachtWorkspaceCard) {
    const added = editor === "new";
    change((current) => ({
      ...current,
      yachts: added
        ? [yacht, ...current.yachts]
        : current.yachts.map((item) => (item.id === yacht.id ? yacht : item)),
    }));
    notify.success(added ? c.created : c.updated);
    setEditor(null);
  }

  return (
    <Page busy={loading}>
      <PageHeader
        title={c.title}
        back={{ href: "/dashboard", label: c.dashboard }}
        actions={
          data?.canAddYacht && data.yachts.length ? (
            <Button icon={Plus} onClick={() => setEditor("new")}>
              {c.add}
            </Button>
          ) : null
        }
      />

      {!data ? (
        error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading rows={3} />
        )
      ) : data.yachts.length ? (
        <div className={styles.yachtList}>
          {data.yachts.map((yacht) => (
            <YachtCard
              key={yacht.id}
              yacht={yacht}
              // The form begins with these values and sends all of them back.
              locked={old}
              onEdit={() => setEditor(yacht)}
            />
          ))}
        </div>
      ) : data.canAddYacht ? (
        <EmptyState
          icon={Ship}
          title={c.emptyTitle}
          action={
            <Button tone="primary" icon={Plus} onClick={() => setEditor("new")}>
              {c.add}
            </Button>
          }
        >
          {c.emptyHelp}
        </EmptyState>
      ) : (
        <EmptyState
          icon={Ship}
          title={c.crewTitle}
          action={
            <ButtonLink tone="primary" href="/crew/tasks">
              {c.openMyDeck}
            </ButtonLink>
          }
        >
          {c.crewHelp}
        </EmptyState>
      )}

      {editor ? (
        <YachtForm
          yacht={editor === "new" ? null : editor}
          onClose={() => setEditor(null)}
          onSaved={saved}
        />
      ) : null}
    </Page>
  );
}

function YachtCard({
  yacht,
  locked,
  onEdit,
}: {
  yacht: YachtWorkspaceCard;
  locked: boolean;
  onEdit: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const country = countryOptionFromCode(yacht.flag);
  const missing = <span className={styles.missing}>{c.missing}</span>;
  const photo = yacht.photoUrl ? steadyLink(yacht.photoUrl) : null;
  return (
    <article className={styles.card} aria-labelledby={`yacht-${yacht.id}`}>
      <YachtPhoto
        key={photo}
        src={photo}
        alt={yacht.name}
        emptyLabel={c.noPhoto}
      />
      <div className={styles.cardBody}>
        <div className={styles.cardHeading}>
          <h2 id={`yacht-${yacht.id}`}>{yacht.name}</h2>
          <button
            type="button"
            className={styles.editButton}
            disabled={locked}
            onClick={onEdit}
            aria-label={`${c.edit}: ${yacht.name}`}
          >
            <Pencil size={16} aria-hidden />
            <span>{c.edit}</span>
          </button>
        </div>
        <dl className={styles.details}>
          <div>
            <dt>{c.type}</dt>
            <dd>
              {yacht.yachtType
                ? formatJobYachtType(yacht.yachtType, language)
                : missing}
            </dd>
          </div>
          <div>
            <dt>{c.model}</dt>
            <dd>{yacht.model || missing}</dd>
          </div>
          <div>
            <dt>{c.crew}</dt>
            <dd>
              {yacht.crewSize === null
                ? missing
                : `${yacht.crewSize} ${yacht.crewSize === 1 ? c.member : c.members}`}
            </dd>
          </div>
          <div>
            <dt>{c.flag}</dt>
            <dd className={styles.flag}>
              {country ? (
                <>
                  <span className={styles.flagEmoji} aria-hidden>
                    {country.flag}
                  </span>
                  <span>{countryNameForLanguage(country, language)}</span>
                </>
              ) : (
                yacht.flag || missing
              )}
            </dd>
          </div>
        </dl>
        <div className={styles.open}>
          <ButtonLink
            tone="primary"
            wide
            href={`/yachts/${yacht.id}`}
            aria-label={`${c.open}: ${yacht.name}`}
          >
            {c.open}
            <ArrowRight aria-hidden />
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}

function YachtPhoto({
  src,
  alt,
  emptyLabel,
}: {
  src: string | null;
  alt: string;
  emptyLabel: string;
}) {
  const photo = usePhoto(src);
  return (
    <div className={styles.photo} data-empty={photo.link ? undefined : true}>
      {photo.link ? (
        <Image
          src={photo.link}
          alt={alt}
          fill
          unoptimized
          sizes="(max-width: 767px) 100vw, 520px"
          className={styles.photoImage}
          onError={photo.onError}
        />
      ) : (
        <>
          <Ship size={60} strokeWidth={1.1} aria-hidden />
          {src ? null : <span>{emptyLabel}</span>}
        </>
      )}
    </div>
  );
}
