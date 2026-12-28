"use client";

import {
  BadgeCheck,
  FileX2,
  RotateCcw,
  ShipWheel,
  Star,
  ThumbsDown,
  UserX,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CrewPortalAccessLink } from "../../../../../../components/CrewPortalAccessLink";
import { CrewProfileView } from "../../../../../../components/CrewCandidatePresentation";
import { crewAvailabilityLabel } from "../../../../../../components/crewProfileTexts";
import { InviteToYachtDialog } from "../../../../../../components/invitations/InviteToYachtDialog";
import { useLanguage } from "../../../../../../components/LanguageProvider";
import { BlockedNote } from "../../../../../../components/safety/BlockedNote";
import { MessageButton } from "../../../../../../components/safety/MessageButton";
import { SafetyActions } from "../../../../../../components/safety/SafetyActions";
import { useOwnBlock } from "../../../../../../components/safety/useBlocking";
import { Button, ButtonLink } from "../../../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  Facts,
  Pill,
} from "../../../../../../components/ui/Card";
import { Segments } from "../../../../../../components/ui/Form";
import {
  ActionRow,
  BackLink,
  Page,
  Stack,
} from "../../../../../../components/ui/Page";
import {
  EmptyState,
  ErrorState,
  Loading,
  Note,
} from "../../../../../../components/ui/State";
import { formatMoment } from "../../../../../../lib/dates";
import { confirmAction, notify } from "../../../../../../lib/feedback";
import { translatePhrase } from "../../../../../../lib/i18n";
import type {
  EmployerJobApplicationStatus,
  EmployerJobApplicationView,
} from "../../../../../../lib/jobApplications";
import {
  applicantName,
  employerApplicationLabel,
  isDeletedAccount,
} from "../../../../../../lib/jobLabels";
import { formatJobListingNumber } from "../../../../../../lib/jobPosts";
import {
  memberApi,
  memberApiMessage,
  refreshMemberData,
  useMemberData,
} from "../../../../../../lib/memberApi";
import { positionLabel } from "../../../../../../lib/yachtLabels";

const copy = {
  en: {
    back: "Job post",
    people: "Applicants",
    title: "Application",
    job: "Job post",
    sent: "Applied on",
    available: "Can start",
    note: "Note from the applicant",
    cv: "Open CV",
    noCv: "This CV cannot be opened at the moment.",
    write: "Send a message",
    blocked: "You blocked this person. You cannot write to each other.",
    decision: "Your decision",
    decisionHint: "The applicant sees your decision under My applications.",
    shortlist: "Shortlist",
    hire: "Hired",
    reject: "Not selected",
    undo: "Undo decision",
    unlist: "Remove from shortlist",
    hireTitle: "Mark as hired?",
    hireText: (name: string) =>
      `${name} will see it under My applications. You can undo it later.`,
    hireConfirm: "Yes, hired",
    rejectTitle: "Turn this application down?",
    rejectText: (name: string) =>
      `${name} will see it under My applications. You can undo it for 30 days.`,
    rejectConfirm: "Turn down",
    cancel: "Cancel",
    done: {
      reviewing: "Decision undone.",
      shortlisted: "Added to the shortlist.",
      hired: "Marked as hired.",
      rejected: "Application turned down.",
    },
    rejectedText: "You turned this application down.",
    hiredTitle: "What comes next?",
    hiredText:
      "Add them to the crew of your yacht to share checklists and documents.",
    addToYacht: "Add to my yacht",
    closeJob: "Take job post offline",
    jobClosed:
      "The job post is offline. Other applicants see that it is filled.",
    goneTitle: "This application no longer exists",
    goneText: "The applicant may have withdrawn it.",
    leftTitle: "This person deleted their account",
    leftText:
      "Their profile can no longer be viewed. The other person is still applying.",
    pausedTitle: "Applications are not available",
    pausedText:
      "Posting was paused for your account. Write to us if you think this is a mistake.",
    contact: "Contact us",
  },
  tr: {
    back: "İlan",
    people: "Başvuranlar",
    title: "Başvuru",
    job: "İlan",
    sent: "Başvuru tarihi",
    available: "İşe başlayabilir",
    note: "Adayın notu",
    cv: "CV’yi aç",
    noCv: "Bu CV şu anda açılamıyor.",
    write: "Mesaj gönder",
    blocked: "Bu kişiyi engellediniz. Birbirinize yazamazsınız.",
    decision: "Kararınız",
    decisionHint: "Aday kararınızı Başvurularım sayfasında görür.",
    shortlist: "Kısa listeye al",
    hire: "İşe aldım",
    reject: "Uygun değil",
    undo: "Kararı geri al",
    unlist: "Kısa listeden çıkar",
    hireTitle: "İşe alındı olarak işaretlensin mi?",
    hireText: (name: string) =>
      `${name} bunu Başvurularım sayfasında görür. Kararı sonra geri alabilirsiniz.`,
    hireConfirm: "Evet, işe aldım",
    rejectTitle: "Başvuru olumsuz yanıtlansın mı?",
    rejectText: (name: string) =>
      `${name} bunu Başvurularım sayfasında görür. Kararı 30 gün içinde geri alabilirsiniz.`,
    rejectConfirm: "Olumsuz yanıtla",
    cancel: "Vazgeç",
    done: {
      reviewing: "Karar geri alındı.",
      shortlisted: "Kısa listeye alındı.",
      hired: "İşe alındı olarak işaretlendi.",
      rejected: "Başvuru olumsuz yanıtlandı.",
    },
    rejectedText: "Bu başvuruyu olumsuz yanıtladınız.",
    hiredTitle: "Sırada ne var?",
    hiredText:
      "Yatınızın ekibine ekleyin; kontrol listelerini ve belgeleri paylaşabilirsiniz.",
    addToYacht: "Yatıma ekle",
    closeJob: "İlanı yayından kaldır",
    jobClosed:
      "İlan yayından kalktı. Diğer adaylar pozisyonun dolduğunu görür.",
    goneTitle: "Bu başvuru artık yok",
    goneText: "Aday başvurusunu geri çekmiş olabilir.",
    leftTitle: "Bu kişi hesabını sildi",
    leftText: "Profili artık görüntülenemez. Diğer kişinin başvurusu sürüyor.",
    pausedTitle: "Başvurular açılamıyor",
    pausedText:
      "Hesabınız için ilan verme durduruldu. Bir yanlışlık olduğunu düşünüyorsanız bize yazın.",
    contact: "Bize yazın",
  },
};

type View = EmployerJobApplicationView & { memberId: string };

/** One application: the person, what they wrote and the decision. */
export function ApplicationPage({
  jobId,
  applicationId,
}: {
  jobId: string;
  applicationId: string;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const address = `/api/employer/job-posts/${encodeURIComponent(jobId)}/applications/${encodeURIComponent(applicationId)}`;
  const { data, error, loading, reload, change } = useMemberData<View>(address);
  // A joint application has several people; the first one comes with it.
  const [member, setMember] = useState("");
  const shownMember = member || data?.memberId || "";
  const other = useMemberData<View>(
    data && shownMember !== data.memberId
      ? `${address}?member=${shownMember}`
      : null,
  );
  const candidate =
    data && shownMember === data.memberId
      ? data.candidate
      : other.data?.candidate;
  const left = Boolean(candidate && isDeletedAccount(candidate.displayName));

  const status = data?.application.status;
  const version = data?.application.version;
  const opened = useRef("");
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    // Looking at a new application is the first step of reviewing it.
    if (status !== "submitted" || opened.current === address) return;
    opened.current = address;
    void memberApi<{ status: EmployerJobApplicationStatus; version: number }>(
      address,
      { method: "PATCH", body: { status: "reviewing", version } },
    )
      .then((result) => {
        change((current) => ({
          ...current,
          application: { ...current.application, ...result },
        }));
        refreshMemberData("/api/employer/job-posts");
      })
      .catch(() => undefined)
      .finally(() => setSettled(true));
  }, [address, change, status, version]);

  const decision =
    data && candidate ? (
      <Decision
        view={data}
        candidate={candidate}
        memberId={shownMember}
        availability={
          (!left &&
            data.application.members.find((person) => person.id === shownMember)
              ?.candidate.availabilityStatus) ||
          ""
        }
        address={address}
        waiting={status === "submitted" && !settled}
        onChanged={(result) =>
          change((current) => ({
            ...current,
            application: { ...current.application, ...result },
          }))
        }
      />
    ) : null;

  return (
    <Page busy={loading || other.loading}>
      <BackLink href={`/hiring/jobs/${jobId}`} label={c.back} />
      {!data ? (
        !error ? (
          <Loading rows={6} />
        ) : error.status === 404 ? (
          <EmptyState
            level={1}
            icon={UserX}
            title={c.goneTitle}
            action={
              <ButtonLink href={`/hiring/jobs/${jobId}`} tone="primary">
                {c.back}
              </ButtonLink>
            }
          >
            {c.goneText}
          </EmptyState>
        ) : error.code === "posting_unavailable" ? (
          <Note
            tone="warning"
            title={c.pausedTitle}
            actions={
              <ButtonLink href="/support" size="small">
                {c.contact}
              </ButtonLink>
            }
          >
            {c.pausedText}
          </Note>
        ) : (
          <ErrorState onRetry={() => void reload()} />
        )
      ) : (
        <Stack>
          {data.application.members.length > 1 ? (
            <Segments
              label={c.people}
              value={shownMember}
              onChange={setMember}
              options={data.application.members.map((person) => ({
                value: person.id,
                label: applicantName(person.candidate.displayName, language),
              }))}
            />
          ) : null}
          {left ? (
            <>
              <EmptyState level={1} icon={UserX} title={c.leftTitle}>
                {c.leftText}
              </EmptyState>
              {decision}
            </>
          ) : candidate ? (
            <CrewProfileView
              key={shownMember}
              profile={candidate}
              personal={candidate}
              actions={decision}
            />
          ) : other.error ? (
            <ErrorState onRetry={() => void other.reload()} />
          ) : (
            <Loading rows={6} />
          )}
        </Stack>
      )}
    </Page>
  );
}

function Decision({
  view: { job, application },
  candidate,
  memberId,
  availability,
  address,
  waiting,
  onChanged,
}: {
  view: View;
  candidate: View["candidate"];
  memberId: string;
  availability: string;
  address: string;
  /** The application is just being marked as seen. */
  waiting: boolean;
  onChanged: (result: {
    status: EmployerJobApplicationStatus;
    version: number;
  }) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState<
    EmployerJobApplicationStatus | "close" | null
  >(null);
  const [inviting, setInviting] = useState(false);
  const { status, version, coverNote, submittedAt, members } = application;
  const label = employerApplicationLabel(status, language);
  const left = isDeletedAccount(candidate.displayName);
  const subject = {
    kind: "application",
    id: application.id,
    memberId,
  } as const;
  const blockId = useOwnBlock(subject);
  const everyone = members
    .map((person) => person.candidate.displayName)
    .filter((name) => !isDeletedAccount(name))
    .join(", ");

  async function decide(next: EmployerJobApplicationStatus) {
    if (next === "hired" || next === "rejected") {
      const hire = next === "hired";
      const confirmed = await confirmAction({
        title: hire ? c.hireTitle : c.rejectTitle,
        message: hire ? c.hireText(everyone) : c.rejectText(everyone),
        confirmLabel: hire ? c.hireConfirm : c.rejectConfirm,
        cancelLabel: c.cancel,
        tone: hire ? "default" : "danger",
      });
      if (!confirmed) return;
    }
    setBusy(next);
    try {
      const result = await memberApi<{
        status: EmployerJobApplicationStatus;
        version: number;
      }>(address, { method: "PATCH", body: { status: next, version } });
      onChanged({ status: result.status, version: result.version });
      notify.success(c.done[next]);
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
    } finally {
      setBusy(null);
      refreshMemberData("/api/employer/job-posts");
    }
  }

  async function closeJob() {
    setBusy("close");
    try {
      await memberApi(`/api/employer/job-posts/${job.id}`, {
        method: "POST",
        body: { action: "close", reason: "filled", version: job.version },
      });
      notify.success(c.jobClosed);
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
    } finally {
      setBusy(null);
      refreshMemberData("/api/employer/job-posts");
    }
  }

  const button = (
    next: EmployerJobApplicationStatus,
    text: string,
    look: Partial<Parameters<typeof Button>[0]>,
  ) => (
    <Button
      {...look}
      pending={busy === next}
      disabled={busy !== null || waiting}
      onClick={() => void decide(next)}
    >
      {text}
    </Button>
  );

  return (
    <>
      <Card
        title={c.title}
        actions={<Pill tone={label.tone}>{label.text}</Pill>}
      >
        <CardBody>
          <Stack>
            <Facts
              items={[
                {
                  label: c.job,
                  value: (
                    <Link href={`/hiring/jobs/${job.id}`}>
                      {positionLabel(job.position, language)}{" "}
                      {formatJobListingNumber(job.listingNumber)}
                    </Link>
                  ),
                },
                { label: c.sent, value: formatMoment(submittedAt, language) },
                {
                  label: c.available,
                  value: availability
                    ? crewAvailabilityLabel(availability, language)
                    : "",
                },
              ]}
            />
            {coverNote ? (
              <Note tone="neutral" title={c.note}>
                <p style={{ whiteSpace: "pre-line" }}>{coverNote}</p>
              </Note>
            ) : null}
            {left ? null : blockId ? (
              <BlockedNote blockId={blockId}>{c.blocked}</BlockedNote>
            ) : (
              <>
                <ActionRow>
                  {candidate.portalAvailable && candidate.publicCrewId ? (
                    <CrewPortalAccessLink
                      publicCrewId={candidate.publicCrewId}
                      returnCrewId={candidate.publicCrewId}
                    >
                      {c.cv}
                    </CrewPortalAccessLink>
                  ) : null}
                  <MessageButton subject={subject}>{c.write}</MessageButton>
                </ActionRow>
                {candidate.portalAvailable ? null : (
                  <CardHint>{c.noCv}</CardHint>
                )}
              </>
            )}
          </Stack>
        </CardBody>
        {left ? null : (
          <CardFooter>
            <SafetyActions subject={subject} blocked={Boolean(blockId)} />
          </CardFooter>
        )}
      </Card>

      <Card title={c.decision}>
        <CardBody>
          <Stack>
            {status === "hired" ? (
              <>
                <Note tone="success" title={c.hiredTitle}>
                  {c.hiredText}
                </Note>
                <ActionRow>
                  {candidate.publicCrewId ? (
                    <Button
                      tone="primary"
                      icon={ShipWheel}
                      disabled={busy !== null}
                      onClick={() => setInviting(true)}
                    >
                      {c.addToYacht}
                    </Button>
                  ) : null}
                  {job.availability === "active" ? (
                    <Button
                      icon={XCircle}
                      pending={busy === "close"}
                      disabled={busy !== null}
                      onClick={() => void closeJob()}
                    >
                      {c.closeJob}
                    </Button>
                  ) : null}
                  {button("reviewing", c.undo, {
                    tone: "quiet",
                    icon: RotateCcw,
                  })}
                </ActionRow>
              </>
            ) : status === "rejected" ? (
              <>
                <Note tone="neutral">{c.rejectedText}</Note>
                <ActionRow>
                  {button("reviewing", c.undo, { icon: RotateCcw })}
                </ActionRow>
              </>
            ) : (
              <>
                <ActionRow>
                  {status === "shortlisted"
                    ? button("hired", c.hire, {
                        tone: "primary",
                        icon: BadgeCheck,
                      })
                    : button("shortlisted", c.shortlist, {
                        tone: "primary",
                        icon: Star,
                      })}
                  {status === "shortlisted"
                    ? button("reviewing", c.unlist, { icon: FileX2 })
                    : button("hired", c.hire, { icon: BadgeCheck })}
                  {button("rejected", c.reject, {
                    tone: "danger",
                    icon: ThumbsDown,
                  })}
                </ActionRow>
                <CardHint>{c.decisionHint}</CardHint>
              </>
            )}
          </Stack>
        </CardBody>
      </Card>

      {inviting ? (
        <InviteToYachtDialog
          crewId={candidate.publicCrewId}
          name={candidate.displayName}
          position={job.position}
          onClose={() => setInviting(false)}
        />
      ) : null}
    </>
  );
}
