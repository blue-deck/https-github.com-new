"use client";

import {
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  FilePenLine,
  LifeBuoy,
  RotateCcw,
  Share2,
  Trash2,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import {
  Button,
  ButtonLink,
  TextButton,
} from "../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  Facts,
  Pill,
} from "../../../../components/ui/Card";
import { Dialog } from "../../../../components/ui/Dialog";
import {
  ActionRow,
  Page,
  PageHeader,
  Stack,
} from "../../../../components/ui/Page";
import { ErrorState, Loading } from "../../../../components/ui/State";
import { useShare } from "../../../../components/ui/useShare";
import { formatDay } from "../../../../lib/dates";
import { failureText } from "../../../../lib/failureText";
import { confirmAction, notify } from "../../../../lib/feedback";
import { jobPostStateLabel } from "../../../../lib/jobLabels";
import {
  formatJobEmploymentType,
  formatJobListingNumber,
  jobPostDaysLeft,
  jobPostState,
  type EmployerJobPost,
} from "../../../../lib/jobPosts";
import { formatJobSalary } from "../../../../lib/jobSalary";
import {
  memberApi,
  refreshMemberData,
  useMemberData,
} from "../../../../lib/memberApi";
import { placeLabel } from "../../../../lib/places";
import { positionLabel } from "../../../../lib/yachtLabels";
import { JobPostMissing } from "../JobPostMissing";
import { JobPostApplications } from "./JobPostApplications";

const copy = {
  en: {
    back: "My job posts",
    fallbackTitle: "Job post",
    state: "Job post",
    onlineUntil: "Online until",
    daysLeft: (day: string, days: number) =>
      days === 1 ? `${day} (last day)` : `${day} (${days} days left)`,
    closedOn: "Closed on",
    startDate: "Start date",
    salary: "Salary",
    employment: "Employment",
    draftText: "Only you can see this job post. Publish it when it is ready.",
    removedText:
      "BlueDeck has taken this job post offline because it breaks our rules. If you think this is a mistake, write to us.",
    support: "Write to support",
    finish: "Complete and publish",
    edit: "Edit",
    view: "View",
    share: "Share",
    copied: "Link copied",
    extend: "Renew for a month",
    extended: (day: string) => `Your job post is now online until ${day}.`,
    copy: "Make a copy",
    copyMade: "Copy saved as a draft. Check it and publish it.",
    again: "Publish again",
    close: "Take offline",
    closeTitle: "Take this job post offline?",
    closeText:
      "Nobody can see it or apply any more. You keep the applications you have received.",
    filled: "The position is filled",
    withdrawn: "Take offline for another reason",
    cancel: "Cancel",
    filledDone: "The job post is offline. Applicants see that it is filled.",
    withdrawnDone: "The job post is offline.",
    delete: "Delete",
    deleteTitle: "Delete this job post?",
    deleteText: "It cannot be brought back.",
    deleted: "Job post deleted.",
  },
  tr: {
    back: "İlanlarım",
    fallbackTitle: "İş ilanı",
    state: "İlan",
    onlineUntil: "Yayın bitişi",
    daysLeft: (day: string, days: number) =>
      days === 1 ? `${day} (son gün)` : `${day} (${days} gün kaldı)`,
    closedOn: "Kapandığı tarih",
    startDate: "Başlangıç tarihi",
    salary: "Maaş",
    employment: "Çalışma türü",
    draftText: "Bu ilanı yalnızca siz görüyorsunuz. Hazır olunca yayınlayın.",
    removedText:
      "BlueDeck bu ilanı kurallara uymadığı için yayından kaldırdı. Bunun bir hata olduğunu düşünüyorsanız bize yazın.",
    support: "Desteğe yazın",
    finish: "Tamamla ve yayınla",
    edit: "Düzenle",
    view: "Görüntüle",
    share: "Paylaş",
    copied: "Bağlantı kopyalandı",
    extend: "Süreyi yenile",
    extended: (day: string) => `İlanınız ${day} tarihine kadar yayında.`,
    copy: "Kopyasını oluştur",
    copyMade: "Kopya taslak olarak kaydedildi. Kontrol edip yayınlayın.",
    again: "Yeniden yayınla",
    close: "Yayından kaldır",
    closeTitle: "İlan yayından kaldırılsın mı?",
    closeText:
      "İlanı artık kimse göremez ve başvuramaz. Gelen başvurular sizde kalır.",
    filled: "Pozisyon doldu",
    withdrawn: "Başka bir nedenle kaldır",
    cancel: "Vazgeç",
    filledDone: "İlan yayından kalktı. Başvuranlar pozisyonun dolduğunu görür.",
    withdrawnDone: "İlan yayından kalktı.",
    delete: "Sil",
    deleteTitle: "Bu ilan silinsin mi?",
    deleteText: "Silinen ilan geri getirilemez.",
    deleted: "İlan silindi.",
  },
};

/** One job post of the member: where it stands and who applied. */
export function JobPostPage({ jobId }: { jobId: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, loading, reload } = useMemberData<{
    job: EmployerJobPost;
    deletable: boolean;
  }>(`/api/employer/job-posts/${encodeURIComponent(jobId)}`);
  const job = data?.job;
  return (
    <Page width="narrow" busy={loading}>
      <PageHeader
        title={job ? positionLabel(job.position, language) : c.fallbackTitle}
        description={
          job
            ? [
                formatJobListingNumber(job.listingNumber),
                placeLabel(job.location, language),
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        back={{ href: "/hiring", label: c.back }}
      />
      {job ? (
        <Stack>
          <JobPostStatus job={job} deletable={data.deletable} />
          {job.publishedAt ? <JobPostApplications jobId={job.id} /> : null}
        </Stack>
      ) : !error ? (
        <Loading />
      ) : error.status === 404 ? (
        <JobPostMissing />
      ) : (
        <ErrorState onRetry={() => void reload()} />
      )}
    </Page>
  );
}

type Change = "extend" | "close" | "copy" | "delete";

function JobPostStatus({
  job,
  deletable,
}: {
  job: EmployerJobPost;
  deletable: boolean;
}) {
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState<Change | null>(null);
  const [closing, setClosing] = useState(false);
  // Pressing the button again never makes a second copy.
  const [copyId] = useState(() => crypto.randomUUID());
  const { copied, share } = useShare();
  const state = jobPostState(job);
  const label = jobPostStateLabel(state, language);
  const online = state === "published";
  const daysLeft = jobPostDaysLeft(job);
  const address = `/api/employer/job-posts/${job.id}`;

  async function change(kind: Change, run: () => Promise<void>) {
    setBusy(kind);
    try {
      await run();
    } catch (error) {
      notify.error(failureText(error, language));
      // The state shown here may be the reason, so it is read again.
      refreshMemberData("/api/employer/job-posts");
    } finally {
      setBusy(null);
    }
  }

  const extend = () =>
    change("extend", async () => {
      const result = await memberApi<{ job: EmployerJobPost }>(address, {
        method: "POST",
        body: { action: "extend", version: job.version },
      });
      refreshMemberData("/api/employer/job-posts");
      notify.success(c.extended(formatDay(result.job.expiresAt, language)));
    });

  const close = (reason: "filled" | "cancelled") =>
    change("close", async () => {
      await memberApi(address, {
        method: "POST",
        body: { action: "close", reason, version: job.version },
      });
      refreshMemberData("/api/employer/job-posts");
      setClosing(false);
      notify.success(reason === "filled" ? c.filledDone : c.withdrawnDone);
    });

  const makeCopy = () =>
    change("copy", async () => {
      const result = await memberApi<{ job: EmployerJobPost }>(address, {
        method: "POST",
        body: { action: "copy", copyId },
      });
      refreshMemberData("/api/employer/job-posts");
      notify.success(c.copyMade);
      router.push(`/hiring/jobs/${result.job.id}/edit`);
    });

  async function remove() {
    const confirmed = await confirmAction({
      title: c.deleteTitle,
      message: c.deleteText,
      confirmLabel: c.delete,
      cancelLabel: c.cancel,
      tone: "danger",
    });
    if (!confirmed) return;
    await change("delete", async () => {
      await memberApi(`${address}?version=${job.version}`, {
        method: "DELETE",
      });
      notify.success(c.deleted);
      router.replace("/hiring");
      refreshMemberData("/api/employer/job-posts");
    });
  }

  return (
    <>
      <Card
        title={c.state}
        actions={<Pill tone={label.tone}>{label.text}</Pill>}
      >
        <CardBody>
          <Stack>
            {state === "draft" ? <p>{c.draftText}</p> : null}
            {state === "removed" ? <p>{c.removedText}</p> : null}
            <Facts
              items={[
                online
                  ? {
                      label: c.onlineUntil,
                      value: c.daysLeft(
                        formatDay(job.expiresAt, language),
                        daysLeft,
                      ),
                    }
                  : null,
                state !== "draft" && !online
                  ? {
                      label: c.closedOn,
                      value: formatDay(job.closedAt || job.expiresAt, language),
                    }
                  : null,
                {
                  label: c.startDate,
                  value: formatDay(job.startDate, language),
                },
                {
                  label: c.salary,
                  value: formatJobSalary(job.salary, language),
                },
                {
                  label: c.employment,
                  value: formatJobEmploymentType(job.employmentType, language),
                },
              ]}
            />
            <ActionRow>
              {state === "draft" ? (
                <ButtonLink
                  href={`/hiring/jobs/${job.id}/edit`}
                  tone="primary"
                  icon={FilePenLine}
                >
                  {c.finish}
                </ButtonLink>
              ) : online ? (
                <>
                  <ButtonLink
                    href={`/hiring/jobs/${job.id}/edit`}
                    icon={FilePenLine}
                  >
                    {c.edit}
                  </ButtonLink>
                  <ButtonLink href={`/jobs/${job.id}`} icon={ExternalLink}>
                    {c.view}
                  </ButtonLink>
                  <Button
                    icon={copied ? Check : Share2}
                    onClick={() =>
                      void share({
                        title: positionLabel(job.position, language),
                        path: `/jobs/${job.id}`,
                      })
                    }
                  >
                    {copied ? c.copied : c.share}
                  </Button>
                  {daysLeft <= 25 ? (
                    <Button
                      icon={CalendarPlus}
                      pending={busy === "extend"}
                      disabled={busy !== null}
                      onClick={() => void extend()}
                    >
                      {c.extend}
                    </Button>
                  ) : null}
                </>
              ) : state === "removed" ? (
                <ButtonLink href="/support" icon={LifeBuoy}>
                  {c.support}
                </ButtonLink>
              ) : (
                <Button
                  tone="primary"
                  icon={RotateCcw}
                  pending={busy === "copy"}
                  disabled={busy !== null}
                  onClick={() => void makeCopy()}
                >
                  {c.again}
                </Button>
              )}
            </ActionRow>
          </Stack>
        </CardBody>
        {online || deletable ? (
          <CardFooter>
            <ActionRow>
              {online ? (
                <>
                  <TextButton
                    icon={Copy}
                    disabled={busy !== null}
                    onClick={() => void makeCopy()}
                  >
                    {c.copy}
                  </TextButton>
                  <TextButton
                    icon={XCircle}
                    tone="danger"
                    disabled={busy !== null}
                    onClick={() => setClosing(true)}
                  >
                    {c.close}
                  </TextButton>
                </>
              ) : (
                <TextButton
                  icon={Trash2}
                  tone="danger"
                  disabled={busy !== null}
                  onClick={() => void remove()}
                >
                  {c.delete}
                </TextButton>
              )}
            </ActionRow>
          </CardFooter>
        ) : null}
      </Card>

      {closing ? (
        <Dialog
          size="small"
          title={c.closeTitle}
          description={c.closeText}
          busy={busy !== null}
          onClose={() => setClosing(false)}
        >
          <Stack>
            <Button
              tone="primary"
              wide
              disabled={busy !== null}
              onClick={() => void close("filled")}
            >
              {c.filled}
            </Button>
            <Button
              wide
              disabled={busy !== null}
              onClick={() => void close("cancelled")}
            >
              {c.withdrawn}
            </Button>
            <Button
              tone="quiet"
              wide
              disabled={busy !== null}
              onClick={() => setClosing(false)}
            >
              {c.cancel}
            </Button>
          </Stack>
        </Dialog>
      ) : null}
    </>
  );
}
