"use client";

import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { CardHint, Facts, WrittenText } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import {
  Field,
  FieldGroup,
  Fields,
  FormError,
  OptionList,
} from "../../../components/ui/Form";
import { Note } from "../../../components/ui/State";
import { accountType } from "../../../lib/accountTypes";
import {
  canBeLifted,
  decisionNoteLimit,
  hasRemovableContent,
  type AdminReport,
  type ReportDecision,
  type ReportedContent,
  type ReportOutcome,
} from "../../../lib/adminReports";
import { formatMoment } from "../../../lib/dates";
import { failureText } from "../../../lib/failureText";
import { confirmAction, notify } from "../../../lib/feedback";
import { formatJobListingNumber } from "../../../lib/jobPosts";
import { isMarketplaceAccountRole } from "../../../lib/marketplaceCapabilities";
import { memberApi, refreshMemberData } from "../../../lib/memberApi";
import { placeLabel } from "../../../lib/places";
import {
  reportReasonLabel,
  reportSubjectLabel,
} from "../../../lib/reportLabels";
import { positionLabel } from "../../../lib/yachtLabels";
import styles from "./reports.module.css";

const copy = {
  en: {
    note: "What the member wrote",
    seen: "What was reported",
    position: "Position",
    location: "Location",
    yacht: "Yacht",
    job: "Job post",
    crewId: "Crew ID",
    reported: "Reported person",
    reporter: "Reporting person",
    name: "Name",
    email: "Email",
    type: "Account",
    administrator: "Administrator",
    count: "Reports about this person",
    from: "Reported by",
    deleted: "Deleted account",
    noName: "No name",
    decision: "Your decision",
    missing: "Choose a decision.",
    options: {
      no_problem: { label: "No problem", detail: "Everything stays as it is." },
      hide: {
        label: "Hide the profile",
        detail:
          "Nobody finds or opens it in Find Crew any more. The member sees a notice.",
      },
      remove: {
        label: "Remove the job post",
        detail: "It goes offline and cannot be published again.",
      },
      account_suspended: {
        label: "Suspend the account",
        detail:
          "The person is signed out and cannot sign in. Profile and job posts disappear.",
      },
    },
    decisionNote: "Note",
    decisionNoteHint: "Only administrators see this.",
    save: "Save decision",
    saved: "Decision saved.",
    suspendTitle: "Suspend this account?",
    suspendText: (name: string) =>
      `${name} is signed out at once and cannot sign in until you open the account again. Then the places on yachts come back, but not the invitations that were waiting.`,
    suspend: "Suspend",
    cancel: "Cancel",
    decided: "Decided on",
    decidedAs: "Decision",
    outcomes: {
      no_problem: "No problem",
      content_removed: "Content removed",
      account_suspended: "Account suspended",
    },
    lifted: "Taken back on",
    liftHidden: "Show the profile again",
    liftSuspended: "Open the account again",
    liftDone: "The measure was taken back.",
  },
  tr: {
    note: "Şikâyet edenin yazdığı",
    seen: "Şikâyet edilen içerik",
    position: "Pozisyon",
    location: "Konum",
    yacht: "Yat",
    job: "İlan",
    crewId: "Crew ID",
    reported: "Şikâyet edilen",
    reporter: "Şikâyet eden",
    name: "Ad",
    email: "E-posta",
    type: "Hesap",
    administrator: "Yönetici",
    count: "Bu kişiyle ilgili şikâyetler",
    from: "Şikâyet eden",
    deleted: "Silinmiş hesap",
    noName: "Ad yok",
    decision: "Kararınız",
    missing: "Bir karar seçin.",
    options: {
      no_problem: { label: "Sorun yok", detail: "Hiçbir şey değişmez." },
      hide: {
        label: "Profili gizle",
        detail:
          "Mürettebat Bul’da artık bulunmaz ve açılmaz. Üye panelinde bir bildirim görür.",
      },
      remove: {
        label: "İlanı kaldır",
        detail: "Yayından kalkar ve yeniden yayınlanamaz.",
      },
      account_suspended: {
        label: "Hesabı askıya al",
        detail:
          "Kişinin oturumu kapanır ve giriş yapamaz. Profili ve ilanları görünmez.",
      },
    },
    decisionNote: "Not",
    decisionNoteHint: "Bunu yalnızca yöneticiler görür.",
    save: "Kararı kaydet",
    saved: "Karar kaydedildi.",
    suspendTitle: "Bu hesap askıya alınsın mı?",
    suspendText: (name: string) =>
      `${name} hemen çıkış yapar; siz hesabı yeniden açana kadar giriş yapamaz. Hesabı açınca yatlardaki yeri geri gelir, bekleyen davetler geri gelmez.`,
    suspend: "Askıya al",
    cancel: "Vazgeç",
    decided: "Karar tarihi",
    decidedAs: "Karar",
    outcomes: {
      no_problem: "Sorun yok",
      content_removed: "İçerik kaldırıldı",
      account_suspended: "Hesap askıya alındı",
    },
    lifted: "Geri alındığı tarih",
    liftHidden: "Profili yeniden göster",
    liftSuspended: "Hesabı yeniden aç",
    liftDone: "Karar geri alındı.",
  },
} as const;

const address = "/api/admin/reports";

/** One report: what happened, who is meant and what the administrator does. */
export function ReportDecisionDialog({
  report,
  onClose,
}: {
  report: AdminReport;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { person } = report;
  const name = person.name || c.noName;
  const isOpen = report.status === "open";
  const liftable = canBeLifted(report);
  const [choice, setChoice] = useState<ReportOutcome | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  async function decide(decision: ReportDecision) {
    if (
      decision === "account_suspended" &&
      !(await confirmAction({
        title: c.suspendTitle,
        message: c.suspendText(name),
        confirmLabel: c.suspend,
        cancelLabel: c.cancel,
      }))
    ) {
      return;
    }
    setProblem("");
    setSaving(true);
    try {
      await memberApi(`${address}/${report.id}`, {
        method: "PATCH",
        body: { decision, note: note.trim() },
      });
      notify.success(decision === "lift" ? c.liftDone : c.saved);
      refreshMemberData(address);
      onClose();
    } catch (error) {
      setProblem(failureText(error, language));
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={reportReasonLabel(report.reason, language)}
      description={[
        reportSubjectLabel(report.kind, language),
        formatMoment(report.createdAt, language),
      ].join(" · ")}
      busy={saving}
      onClose={onClose}
      onSubmit={
        isOpen
          ? () => (choice ? void decide(choice) : setProblem(c.missing))
          : undefined
      }
      footer={
        isOpen ? (
          <Button type="submit" tone="primary" pending={saving}>
            {c.save}
          </Button>
        ) : liftable ? (
          <Button pending={saving} onClick={() => void decide("lift")}>
            {report.outcome === "account_suspended"
              ? c.liftSuspended
              : c.liftHidden}
          </Button>
        ) : null
      }
    >
      <Fields>
        {report.note ? (
          <Note tone="neutral" title={c.note}>
            <WrittenText>{report.note}</WrittenText>
          </Note>
        ) : null}
        <FieldGroup label={c.seen}>
          <Reported report={report} />
        </FieldGroup>
        <FieldGroup label={c.reported}>
          <Facts
            items={[
              { label: c.name, value: name },
              {
                label: c.email,
                value: <a href={`mailto:${person.email}`}>{person.email}</a>,
              },
              {
                label: c.type,
                value: person.administrator
                  ? c.administrator
                  : isMarketplaceAccountRole(person.role)
                    ? accountType(person.role, language).name
                    : "",
              },
              { label: c.count, value: String(person.reports) },
              { label: c.from, value: report.reporter ?? c.deleted },
              report.outcome
                ? { label: c.decidedAs, value: c.outcomes[report.outcome] }
                : null,
              report.decidedAt
                ? {
                    label: c.decided,
                    value: formatMoment(report.decidedAt, language),
                  }
                : null,
              report.liftedAt
                ? {
                    label: c.lifted,
                    value: formatMoment(report.liftedAt, language),
                  }
                : null,
              { label: c.decisionNote, value: report.decisionNote },
            ]}
          />
        </FieldGroup>
        {isOpen ? (
          <>
            <FieldGroup label={c.decision}>
              <OptionList
                label={c.decision}
                options={[
                  { value: "no_problem", ...c.options.no_problem },
                  ...(hasRemovableContent(report.kind)
                    ? [
                        {
                          value: "content_removed" as const,
                          ...(report.kind === "job"
                            ? c.options.remove
                            : c.options.hide),
                        },
                      ]
                    : []),
                  ...(person.administrator
                    ? []
                    : [
                        {
                          value: "account_suspended" as const,
                          ...c.options.account_suspended,
                        },
                      ]),
                ]}
                value={choice}
                disabled={saving}
                onChange={(value) => {
                  setChoice(value);
                  setProblem("");
                }}
              />
            </FieldGroup>
            <Field label={c.decisionNote} hint={c.decisionNoteHint} optional>
              {(control) => (
                <textarea
                  {...control}
                  rows={2}
                  maxLength={decisionNoteLimit}
                  value={note}
                  disabled={saving}
                  onChange={(event) => setNote(event.target.value)}
                />
              )}
            </Field>
          </>
        ) : null}
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}

/** What was reported, as it looked at that moment. */
function Reported({ report }: { report: AdminReport }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { content } = report;
  return (
    <>
      <Facts
        items={[
          content.crewId
            ? {
                label: c.crewId,
                value: (
                  <a
                    href={`/find-crew/${encodeURIComponent(content.crewId)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {content.crewId}
                  </a>
                ),
              }
            : null,
          content.title
            ? {
                label: c.job,
                value: (
                  <a
                    href={`/jobs/${encodeURIComponent(report.subjectId)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {jobTitle(content, language)}
                  </a>
                ),
              }
            : null,
          { label: c.yacht, value: content.yacht },
          {
            label: c.position,
            // Most job posts are called like the position.
            value:
              content.position === content.title
                ? ""
                : positionLabel(content.position || "", language),
          },
          {
            label: c.location,
            value: placeLabel(content.location || "", language),
          },
        ]}
      />
      {content.text ? <WrittenText>{content.text}</WrittenText> : null}
      {content.messages ? (
        <ol className={styles.messages}>
          {content.messages.map((message, index) => (
            <li key={index} data-from={message.from}>
              <strong>
                {message.from === "reported" ? c.reported : c.reporter}
              </strong>
              <p>{message.text}</p>
              <CardHint>{formatMoment(message.at, language)}</CardHint>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

function jobTitle(content: ReportedContent, language: "en" | "tr") {
  return [
    positionLabel(content.title || "", language) || content.title,
    content.number ? formatJobListingNumber(content.number) : "",
  ]
    .filter(Boolean)
    .join(" ");
}
