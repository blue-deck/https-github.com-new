"use client";

import {
  ArrowRight,
  BookOpen,
  Copy,
  IdCard,
  Pencil,
  Plus,
  Ship,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { InvitationOffer } from "../../components/invitations/InvitationOffer";
import { useLanguage } from "../../components/LanguageProvider";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Card, Row, Rows } from "../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../components/ui/Page";
import { Photo } from "../../components/ui/Photo";
import { EmptyState, ErrorState, Loading } from "../../components/ui/State";
import { useCopy } from "../../components/ui/useCopy";
import { refreshAccountAccess } from "../../lib/accountAccess";
import {
  countryNameForLanguage,
  countryOptionFromCode,
} from "../../lib/countries";
import type { CrewYacht } from "../../lib/crewWorkspace";
import { formatDay } from "../../lib/dates";
import { notify } from "../../lib/feedback";
import { useMemberData } from "../../lib/memberApi";
import { positionLabel } from "../../lib/yachtLabels";
import { yachtTypeLabel } from "../../lib/yachtTypes";
import type { YachtList, YachtWorkspaceCard } from "../../lib/yachtWorkspace";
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
    crew: "Crew size",
    flag: "Flag",
    members: "people",
    member: "person",
    missing: "Not added",
    noPhoto: "No photo yet",
    captain: "Captain",
    position: "Your position",
    since: "On board since",
    documents: "Documents",
    documentCount: (count: number) => String(count),
    past: "Before",
    log: "My work on board",
    logText: "Your yachts and finished work in the order of time",
    emptyTitle: "Add your first yacht",
    emptyHelp:
      "Then invite your crew and run the whole yacht from one place: defects, checklists, documents and more.",
    noYachtTitle: "You are not on a yacht yet",
    noYachtText:
      "Give your captain your Crew ID. The invitation then appears here.",
    copyId: "Copy Crew ID",
    copied: "Copied",
    noProfileTitle: "Create your crew profile first",
    noProfileText:
      "Captains need it to add you to their yacht. It takes a few minutes.",
    toProfile: "Create profile",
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
    crew: "Mürettebat sayısı",
    flag: "Bayrak",
    members: "kişi",
    member: "kişi",
    missing: "Eklenmedi",
    noPhoto: "Henüz fotoğraf yok",
    captain: "Kaptan",
    position: "Göreviniz",
    since: "Yata katıldığınız gün",
    documents: "Belgeler",
    documentCount: (count: number) => `${count} belge`,
    past: "Daha önce",
    log: "Yatlardaki çalışmalarım",
    logText: "Çalıştığınız yatlar ve bitirdiğiniz işler, tarih sırasıyla",
    emptyTitle: "İlk yatınızı ekleyin",
    emptyHelp:
      "Sonra ekibinizi davet edin ve yatın tamamını tek yerden yönetin: arızalar, kontrol listeleri, belgeler ve fazlası.",
    noYachtTitle: "Henüz bir yatta değilsiniz",
    noYachtText:
      "Kaptanınıza Crew ID’nizi verin. Daveti gönderdiğinde burada görünür.",
    copyId: "Crew ID’yi kopyala",
    copied: "Kopyalandı",
    noProfileTitle: "Önce mürettebat profilinizi oluşturun",
    noProfileText: "Kaptanlar sizi yata bununla ekler. Birkaç dakika sürer.",
    toProfile: "Profil oluştur",
    created: "Yat eklendi.",
    updated: "Yat bilgileri kaydedildi.",
  },
} as const;

/** Every yacht of an account: those it added, and those it works on. */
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
    // The menu leads right to a single yacht.
    refreshAccountAccess();
    notify.success(added ? c.created : c.updated);
    setEditor(null);
  }

  const header = (actions: ReactNode = null) => (
    <PageHeader
      title={c.title}
      back={{ href: "/dashboard", label: c.dashboard }}
      actions={actions}
    />
  );
  if (!data) {
    return (
      <Page busy={loading}>
        {header()}
        {error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading rows={3} />
        )}
      </Page>
    );
  }

  const { yachts, onBoard, past, invitations, canAddYacht } = data;
  const known = yachts.length + onBoard.length > 0;
  const add = (tone: "primary" | "secondary") => (
    <Button tone={tone} icon={Plus} onClick={() => setEditor("new")}>
      {c.add}
    </Button>
  );
  return (
    <Page>
      {header(canAddYacht && known ? add("secondary") : null)}
      <Stack>
        {invitations.map((invitation) => (
          <InvitationOffer key={invitation.token} invitation={invitation} />
        ))}
        {yachts.map((yacht, index) => (
          <OwnYacht
            key={yacht.id}
            yacht={yacht}
            further={index > 1}
            // The form begins with these values and sends all of them back.
            locked={old}
            onEdit={() => setEditor(yacht)}
          />
        ))}
        {onBoard.map((yacht, index) => (
          <WorkedYacht
            key={yacht.yachtId}
            yacht={yacht}
            further={yachts.length + index > 1}
          />
        ))}
        {known || invitations.length ? null : canAddYacht ? (
          <EmptyState icon={Ship} title={c.emptyTitle} action={add("primary")}>
            {c.emptyHelp}
          </EmptyState>
        ) : (
          <NoYacht crewId={data.crewId} />
        )}
        {past.length || onBoard.length ? (
          <Card title={past.length ? c.past : undefined}>
            <Rows>
              {past.map((yacht) => (
                <Row
                  key={`${yacht.yachtId}-${yacht.since}`}
                  icon={Ship}
                  tone="neutral"
                  title={yacht.name}
                  detail={[
                    positionLabel(yacht.position, language),
                    [yacht.since, yacht.until]
                      .map((day) => formatDay(day, language))
                      .filter(Boolean)
                      .join(" – "),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
              <Row
                href="/crew/tasks/log"
                icon={BookOpen}
                title={c.log}
                detail={c.logText}
              />
            </Rows>
          </Card>
        ) : null}
      </Stack>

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

/** A yacht that this account runs. */
function OwnYacht({
  yacht,
  further,
  locked,
  onEdit,
}: {
  yacht: YachtWorkspaceCard;
  further: boolean;
  locked: boolean;
  onEdit: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const country = countryOptionFromCode(yacht.flag);
  return (
    <YachtCard
      id={yacht.id}
      name={yacht.name}
      photoUrl={yacht.photoUrl}
      further={further}
      action={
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
      }
      details={[
        [
          c.type,
          yacht.yachtType ? yachtTypeLabel(yacht.yachtType, language) : "",
        ],
        [c.model, yacht.model],
        [
          c.crew,
          yacht.crewSize === null
            ? ""
            : `${yacht.crewSize} ${yacht.crewSize === 1 ? c.member : c.members}`,
        ],
        [
          c.flag,
          country ? (
            <span className={styles.flag}>
              <span className={styles.flagEmoji} aria-hidden>
                {country.flag}
              </span>
              <span>{countryNameForLanguage(country, language)}</span>
            </span>
          ) : (
            yacht.flag
          ),
        ],
      ]}
    />
  );
}

/** A yacht that this member works on. */
function WorkedYacht({
  yacht,
  further,
}: {
  yacht: CrewYacht;
  further: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <YachtCard
      id={yacht.yachtId}
      name={yacht.name}
      photoUrl={yacht.photoUrl}
      further={further}
      details={[
        [c.captain, yacht.captainName],
        [c.position, positionLabel(yacht.position, language)],
        [c.since, formatDay(yacht.since, language)],
        [c.documents, c.documentCount(yacht.sharedDocuments)],
      ]}
    />
  );
}

function YachtCard({
  id,
  name,
  photoUrl,
  further,
  action,
  details,
}: {
  id: string;
  name: string;
  photoUrl: string | null;
  /** Below what a screen shows at first; its photo can wait. */
  further: boolean;
  action?: ReactNode;
  details: Array<[label: string, value: ReactNode]>;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <article className={styles.card} aria-labelledby={`yacht-${id}`}>
      <div className={styles.photo}>
        <Photo link={photoUrl} size="medium" alt={name} lazy={further}>
          <Ship size={60} strokeWidth={1.1} aria-hidden />
          {photoUrl ? null : <span>{c.noPhoto}</span>}
        </Photo>
      </div>
      <div className={styles.cardBody}>
        <div className={styles.cardHeading}>
          <h2 id={`yacht-${id}`}>{name}</h2>
          {action}
        </div>
        <dl className={styles.details}>
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {value || <span className={styles.missing}>{c.missing}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <div className={styles.open}>
          <ButtonLink
            tone="primary"
            wide
            href={`/yachts/${id}`}
            aria-label={`${c.open}: ${name}`}
          >
            {c.open}
            <ArrowRight aria-hidden />
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}

/** For somebody who waits for a captain to invite them. */
function NoYacht({ crewId }: { crewId: string | null }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { copied, copy: copyText } = useCopy();
  return crewId ? (
    <EmptyState
      icon={Ship}
      title={c.noYachtTitle}
      action={
        <Button
          tone="primary"
          icon={Copy}
          onClick={() => void copyText(crewId)}
        >
          {copied ? c.copied : `${c.copyId}: ${crewId}`}
        </Button>
      }
    >
      {c.noYachtText}
    </EmptyState>
  ) : (
    <EmptyState
      icon={IdCard}
      title={c.noProfileTitle}
      action={
        <ButtonLink tone="primary" href="/profile">
          {c.toProfile}
        </ButtonLink>
      }
    >
      {c.noProfileText}
    </EmptyState>
  );
}
