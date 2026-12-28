"use client";

import { Bookmark, BriefcaseBusiness, ExternalLink, Undo2 } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { SaveButton } from "../../../components/SaveButton";
import { Button, ButtonLink } from "../../../components/ui/Button";
import {
  Card,
  CardFooter,
  CardHint,
  Facts,
  Pill,
  Row,
  Rows,
  WrittenText,
} from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { Segments } from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import {
  EmptyState,
  ErrorState,
  Loading,
  Note,
} from "../../../components/ui/State";
import { useShowMore } from "../../../components/ui/useShowMore";
import { formatDay, formatMoment } from "../../../lib/dates";
import { failureText } from "../../../lib/failureText";
import type { Language } from "../../../lib/languages";
import { canWithdrawJobApplication } from "../../../lib/jobApplications";
import {
  applicantApplicationLabel,
  jobAvailabilityLabel,
} from "../../../lib/jobLabels";
import {
  formatJobEmploymentType,
  formatJobListingNumber,
} from "../../../lib/jobPosts";
import { formatJobSalary } from "../../../lib/jobSalary";
import { useMemberData } from "../../../lib/memberApi";
import {
  isRunningApplication,
  type MyJobApplication,
  type MyJobApplicationsResponse,
} from "../../../lib/myJobApplications";
import { placeLabel } from "../../../lib/places";
import type { SavedJob, SavedJobList } from "../../../lib/savedLists";
import { positionLabel } from "../../../lib/yachtLabels";
import { useWithdrawApplication } from "../../jobs/useWithdrawApplication";

const copy = {
  en: {
    dashboard: "Dashboard",
    title: "My applications",
    text: "Follow your applications and find the job posts you saved.",
    jobs: "Browse jobs",
    show: "Show",
    applications: "Applications",
    saved: "Saved",
    running: "In progress",
    finished: "Finished",
    emptyTitle: "No applications yet",
    emptyText:
      "Find a position that suits you and apply with your BlueDeck profile.",
    savedEmptyTitle: "No saved job posts",
    savedEmptyText: "Open a job post and tap Save to find it here again.",
    otherTitle: "Applications are for crew and captains",
    otherText: "With your account you post jobs and answer applicants.",
    hiring: "My job posts",
    status: "Status",
    job: "Job post",
    sent: "Applied on",
    startDate: "Start date",
    location: "Location",
    employment: "Employment",
    team: "Joint application",
    teamOwn: "You applied together",
    teamOther: "Your partner sent it for both of you",
    note: "Your note",
    view: "View job post",
    withdraw: "Withdraw",
    onlyPartner: "Only the person who sent this application can withdraw it.",
  },
  tr: {
    dashboard: "Panel",
    title: "Başvurularım",
    text: "Başvurularınızı takip edin, kaydettiğiniz ilanlara dönün.",
    jobs: "İlanlara bak",
    show: "Gösterilecek liste",
    applications: "Başvurular",
    saved: "Kaydedilenler",
    running: "Süren başvurular",
    finished: "Sonuçlananlar",
    emptyTitle: "Henüz başvurunuz yok",
    emptyText: "Size uygun bir pozisyon bulup BlueDeck profilinizle başvurun.",
    savedEmptyTitle: "Kaydedilmiş ilan yok",
    savedEmptyText: "Bir ilanı açıp Kaydet’e dokunun; ilan burada görünür.",
    otherTitle: "Başvurular mürettebat ve kaptanlar içindir",
    otherText: "Bu hesapla ilan verir, başvuranlara yanıt verirsiniz.",
    hiring: "İlanlarım",
    status: "Durum",
    job: "İlan",
    sent: "Başvuru tarihi",
    startDate: "Başlangıç tarihi",
    location: "Konum",
    employment: "Çalışma türü",
    team: "Ortak başvuru",
    teamOwn: "Birlikte başvurdunuz",
    teamOther: "Eşiniz ya da ekip arkadaşınız gönderdi",
    note: "Notunuz",
    view: "İlanı gör",
    withdraw: "Geri çek",
    onlyPartner: "Bu başvuruyu yalnızca gönderen kişi geri çekebilir.",
  },
};

/** What the member applied for, and what they saved for later. */
export function MyApplications({
  startsWithSaved,
}: {
  startsWithSaved: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [tab, setTab] = useState<"applications" | "saved">(
    startsWithSaved ? "saved" : "applications",
  );
  const applications = useMemberData<MyJobApplicationsResponse>(
    "/api/applications",
    { refreshSeconds: 120 },
  );
  const saved = useMemberData<SavedJobList>("/api/jobs/saved");
  const eligible = applications.data?.eligible !== false;
  const shown = tab === "applications" ? applications : saved;

  return (
    <Page width="narrow" busy={shown.loading}>
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: "/dashboard", label: c.dashboard }}
        actions={
          eligible ? <ButtonLink href="/jobs">{c.jobs}</ButtonLink> : null
        }
      />
      {!eligible && !applications.data?.applications.length ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title={c.otherTitle}
          action={
            <ButtonLink href="/hiring" tone="primary">
              {c.hiring}
            </ButtonLink>
          }
        >
          {c.otherText}
        </EmptyState>
      ) : (
        <Stack>
          <Segments
            label={c.show}
            value={tab}
            onChange={setTab}
            options={[
              {
                value: "applications",
                label: c.applications,
                count: applications.data?.applications.length,
              },
              {
                value: "saved",
                label: c.saved,
                count: saved.data?.jobs.length,
              },
            ]}
          />
          {!shown.data ? (
            shown.error ? (
              <ErrorState
                message={failureText(shown.error, language)}
                onRetry={() => void shown.reload()}
              />
            ) : (
              <Loading />
            )
          ) : tab === "applications" ? (
            <ApplicationList
              applications={applications.data?.applications || []}
              language={language}
            />
          ) : (
            <SavedJobs jobs={saved.data?.jobs || []} language={language} />
          )}
        </Stack>
      )}
    </Page>
  );
}

function ApplicationList({
  applications,
  language,
}: {
  applications: MyJobApplication[];
  language: Language;
}) {
  const c = copy[language];
  const [open, setOpen] = useState("");
  const opened = applications.find((application) => application.id === open);
  if (!applications.length) {
    return (
      <EmptyState
        icon={BriefcaseBusiness}
        title={c.emptyTitle}
        action={
          <ButtonLink href="/jobs" tone="primary">
            {c.jobs}
          </ButtonLink>
        }
      >
        {c.emptyText}
      </EmptyState>
    );
  }
  return (
    <>
      <ApplicationCard
        title={c.running}
        applications={applications.filter(isRunningApplication)}
        language={language}
        onOpen={setOpen}
      />
      <ApplicationCard
        title={c.finished}
        applications={applications.filter(
          (entry) => !isRunningApplication(entry),
        )}
        language={language}
        onOpen={setOpen}
      />
      {opened ? (
        <ApplicationDialog
          application={opened}
          language={language}
          onClose={() => setOpen("")}
        />
      ) : null}
    </>
  );
}

function ApplicationCard({
  title,
  applications,
  language,
  onOpen,
}: {
  title: string;
  applications: MyJobApplication[];
  language: Language;
  onOpen: (id: string) => void;
}) {
  const { shown, more } = useShowMore(applications, 15);
  if (!applications.length) return null;
  return (
    <Card title={title}>
      <Rows>
        {shown.map((application) => {
          const status = applicantApplicationLabel(
            application.status,
            language,
          );
          const offline = ["submitted", "reviewing", "shortlisted"].includes(
            application.status,
          )
            ? jobAvailabilityLabel(application.job.jobAvailability, language)
            : "";
          return (
            <Row
              key={application.id}
              icon={BriefcaseBusiness}
              onClick={() => onOpen(application.id)}
              title={positionLabel(application.job.position, language)}
              detail={[
                placeLabel(application.job.location, language),
                formatMoment(application.submittedAt, language),
                offline,
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={<Pill tone={status.tone}>{status.text}</Pill>}
            />
          );
        })}
      </Rows>
      {more ? <CardFooter>{more}</CardFooter> : null}
    </Card>
  );
}

function ApplicationDialog({
  application,
  language,
  onClose,
}: {
  application: MyJobApplication;
  language: Language;
  onClose: () => void;
}) {
  const c = copy[language];
  const { job } = application;
  const { withdraw, withdrawing } = useWithdrawApplication();
  const status = applicantApplicationLabel(application.status, language);
  const offline = jobAvailabilityLabel(job.jobAvailability, language);
  const canWithdraw = canWithdrawJobApplication(application.status);
  const joint = application.applicationMode === "team_couple";
  return (
    <Dialog
      title={positionLabel(job.position, language)}
      description={formatJobListingNumber(job.listingNumber)}
      busy={withdrawing}
      onClose={onClose}
      footer={
        (canWithdraw && application.isOwn) || !offline ? (
          <>
            {canWithdraw && application.isOwn ? (
              <Button
                tone="danger"
                icon={Undo2}
                pending={withdrawing}
                onClick={() =>
                  void withdraw(application).then((done) => {
                    if (done) onClose();
                  })
                }
              >
                {c.withdraw}
              </Button>
            ) : null}
            {offline ? null : (
              <ButtonLink
                href={`/jobs/${job.id}`}
                tone="primary"
                icon={ExternalLink}
              >
                {c.view}
              </ButtonLink>
            )}
          </>
        ) : null
      }
    >
      <Stack>
        <Facts
          items={[
            {
              label: c.status,
              value: <Pill tone={status.tone}>{status.text}</Pill>,
            },
            offline ? { label: c.job, value: offline } : null,
            {
              label: c.sent,
              value: formatMoment(application.submittedAt, language),
            },
            { label: c.location, value: placeLabel(job.location, language) },
            {
              label: c.startDate,
              value: formatDay(job.startDate, language),
            },
            {
              label: c.employment,
              value: formatJobEmploymentType(job.employmentType, language),
            },
            joint
              ? {
                  label: c.team,
                  value: application.isOwn ? c.teamOwn : c.teamOther,
                }
              : null,
          ]}
        />
        {application.coverNote ? (
          <Note tone="neutral" title={c.note}>
            <WrittenText>{application.coverNote}</WrittenText>
          </Note>
        ) : null}
        {canWithdraw && !application.isOwn ? (
          <CardHint>{c.onlyPartner}</CardHint>
        ) : null}
      </Stack>
    </Dialog>
  );
}

function SavedJobs({
  jobs,
  language,
}: {
  jobs: SavedJob[];
  language: Language;
}) {
  const c = copy[language];
  const { shown, more } = useShowMore(jobs, 15);
  if (!jobs.length) {
    return (
      <EmptyState
        icon={Bookmark}
        title={c.savedEmptyTitle}
        action={
          <ButtonLink href="/jobs" tone="primary">
            {c.jobs}
          </ButtonLink>
        }
      >
        {c.savedEmptyText}
      </EmptyState>
    );
  }
  return (
    <Card>
      <Rows>
        {shown.map(({ job, availability }) => {
          const offline = jobAvailabilityLabel(availability, language);
          return (
            <Row
              key={job.id}
              icon={Bookmark}
              tone={offline ? "neutral" : undefined}
              href={offline ? undefined : `/jobs/${job.id}`}
              title={positionLabel(job.position, language)}
              detail={[
                placeLabel(job.location, language),
                formatJobSalary(job.salary, language),
                offline,
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={
                offline ? (
                  <SaveButton
                    kind="jobs"
                    id={job.id}
                    page="/portal/applications?list=saved"
                    look="text"
                  />
                ) : null
              }
            />
          );
        })}
      </Rows>
      {more ? <CardFooter>{more}</CardFooter> : null}
    </Card>
  );
}
