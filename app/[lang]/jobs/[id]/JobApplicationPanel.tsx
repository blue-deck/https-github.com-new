"use client";

import { LogIn, Send, Undo2 } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { BlockedNote } from "../../../components/safety/BlockedNote";
import { SafetyActions } from "../../../components/safety/SafetyActions";
import { useOwnBlock } from "../../../components/safety/useBlocking";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { CardFooter, CardHint, Facts, Pill } from "../../../components/ui/Card";
import {
  Field,
  Fields,
  FormError,
  Segments,
} from "../../../components/ui/Form";
import { Stack } from "../../../components/ui/Page";
import { Loading, Note } from "../../../components/ui/State";
import { useAccountAccess } from "../../../lib/accountAccess";
import { formatMoment } from "../../../lib/dates";
import { notify } from "../../../lib/feedback";
import { translatePhrase } from "../../../lib/i18n";
import {
  canWithdrawJobApplication,
  type OwnJobApplication,
} from "../../../lib/jobApplications";
import { applicantApplicationLabel } from "../../../lib/jobLabels";
import {
  memberApi,
  memberApiMessage,
  refreshMemberData,
  useMemberData,
} from "../../../lib/memberApi";
import { positionLabel } from "../../../lib/yachtLabels";
import { useWithdrawApplication } from "../useWithdrawApplication";
import styles from "./job.module.css";

const copy = {
  en: {
    signIn: "Log in to apply",
    signUp: "Create a crew account",
    loadError: "Your application could not be loaded.",
    retry: "Try again",
    how: "Who applies",
    alone: "Only me",
    together: "Together",
    togetherWith: "You apply together with",
    nobodyYet: "You can also apply together with somebody.",
    add: "Add\u00a0a\u00a0person",
    note: "Note",
    notePlaceholder:
      "Your experience, when you can start and why this position suits you.",
    apply: "Apply",
    applyHint:
      "The employer sees your name, your note and your full CV with contact details and the references you chose to show. Document files are never shared.",
    sent: "Application sent. You can follow it under My applications.",
    status: "Status",
    sentOn: "Applied on",
    all: "My applications",
    withdraw: "Withdraw",
    onlyPartner: "Only the person who sent this application can withdraw it.",
    ownJob: "This is your own job post.",
    manage: "Manage job post",
    closed: "This job post does not take applications at the moment.",
    blocked: "You blocked this employer. You cannot apply here.",
    otherAccount:
      "Applications come from crew and captain accounts. With your account you post jobs.",
    postJob: "Post a job",
  },
  tr: {
    signIn: "Başvurmak için giriş yap",
    signUp: "Mürettebat hesabı aç",
    loadError: "Başvurunuz yüklenemedi.",
    retry: "Yeniden dene",
    how: "Kim başvuruyor",
    alone: "Yalnızca ben",
    together: "Birlikte",
    togetherWith: "Birlikte başvurduğunuz kişiler",
    nobodyYet: "Bu ilana biriyle birlikte de başvurabilirsiniz.",
    add: "Kişi\u00a0ekleyin",
    note: "Not",
    notePlaceholder:
      "Deneyiminizi, ne zaman başlayabileceğinizi ve bu işin neden size uygun olduğunu yazın.",
    apply: "Başvur",
    applyHint:
      "İşveren adınızı, notunuzu ve tam CV’nizi görür; CV’de iletişim bilgileriniz ve göstermeyi seçtiğiniz referanslar yer alır. Belge dosyalarınız paylaşılmaz.",
    sent: "Başvurunuz gönderildi. Başvurularım sayfasından takip edebilirsiniz.",
    status: "Durum",
    sentOn: "Başvuru tarihi",
    all: "Başvurularım",
    withdraw: "Geri çek",
    onlyPartner: "Bu başvuruyu yalnızca gönderen kişi geri çekebilir.",
    ownJob: "Bu sizin ilanınız.",
    manage: "İlanı yönet",
    closed: "Bu ilan şu anda başvuru almıyor.",
    blocked: "Bu ilanın sahibini engellediniz. Buraya başvuramazsınız.",
    otherAccount:
      "Başvurular mürettebat ve kaptan hesaplarıyla yapılır. Bu hesapla ilan verebilirsiniz.",
    postJob: "İlan ver",
  },
};

type OwnApplication = {
  eligible: boolean;
  ownJob: boolean;
  role: string;
  application: OwnJobApplication | null;
  canWithdraw: boolean;
  teamApplicationAllowed: boolean;
  teamMembers: Array<{
    relationshipId: string;
    fullName: string;
    currentPosition: string;
  }>;
};

const applicationAddress = (jobId: string) =>
  `/api/jobs/${encodeURIComponent(jobId)}/application`;

/** On a phone the application stands below the whole text; this leads there. */
export function ApplyShortcut({ jobId }: { jobId: string }) {
  const { language } = useLanguage();
  const account = useAccountAccess();
  const { data } = useMemberData<OwnApplication>(
    account.status === "ready" ? applicationAddress(jobId) : null,
  );
  const open =
    account.status === "signed-out" || (data?.eligible && !data.application);
  return open ? (
    <div className={styles.shortcut}>
      <ButtonLink href="#apply" tone="primary" wide icon={Send}>
        {copy[language].apply}
      </ButtonLink>
    </div>
  ) : null;
}

/** Report the job post, or never meet this employer again. */
export function JobSafety({ jobId }: { jobId: string }) {
  const account = useAccountAccess();
  const { data } = useMemberData<OwnApplication>(
    account.status === "ready" ? applicationAddress(jobId) : null,
  );
  const subject = { kind: "job", id: jobId } as const;
  const blockId = useOwnBlock(subject);
  // The own job post needs neither.
  const others = data ? !data.ownJob : account.status === "signed-out";
  return others ? (
    <CardFooter>
      <SafetyActions subject={subject} blocked={Boolean(blockId)} />
    </CardFooter>
  ) : null;
}

/** Apply for a job post, or see what became of the application. */
export function JobApplicationPanel({ jobId }: { jobId: string }) {
  const c = copy[useLanguage().language];
  const account = useAccountAccess();
  const address = applicationAddress(jobId);
  const { data, error, reload } = useMemberData<OwnApplication>(
    account.status === "ready" ? address : null,
  );
  const blockId = useOwnBlock({ kind: "job", id: jobId });
  const page = encodeURIComponent(`/jobs/${encodeURIComponent(jobId)}#apply`);

  if (account.status === "signed-out") {
    return (
      <Stack>
        <ButtonLink
          href={`/login?next=${page}`}
          tone="primary"
          wide
          icon={LogIn}
        >
          {c.signIn}
        </ButtonLink>
        <ButtonLink href={`/signup/crew?next=${page}`} wide>
          {c.signUp}
        </ButtonLink>
      </Stack>
    );
  }
  if (!data) {
    return error || account.status === "unavailable" ? (
      <Note
        tone="danger"
        actions={
          <Button size="small" onClick={() => void reload()}>
            {c.retry}
          </Button>
        }
      >
        {c.loadError}
      </Note>
    ) : (
      <Loading rows={2} inCard />
    );
  }
  if (blockId) {
    return <BlockedNote blockId={blockId}>{c.blocked}</BlockedNote>;
  }
  if (data.application) {
    return (
      <SentApplication
        application={data.application}
        canWithdraw={data.canWithdraw}
      />
    );
  }
  if (data.eligible) {
    return (
      <ApplicationForm
        address={address}
        partners={data.teamApplicationAllowed ? data.teamMembers : null}
      />
    );
  }
  if (data.ownJob) {
    return (
      <Note
        tone="info"
        actions={
          <ButtonLink
            href={`/hiring/jobs/${encodeURIComponent(jobId)}`}
            size="small"
          >
            {c.manage}
          </ButtonLink>
        }
      >
        {c.ownJob}
      </Note>
    );
  }
  return data.role === "captain" || data.role === "crew" ? (
    <Note tone="info">{c.closed}</Note>
  ) : (
    <Note
      tone="info"
      actions={
        <ButtonLink href="/hiring/jobs/new" size="small">
          {c.postJob}
        </ButtonLink>
      }
    >
      {c.otherAccount}
    </Note>
  );
}

function SentApplication({
  application,
  canWithdraw,
}: {
  application: OwnJobApplication;
  canWithdraw: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const status = applicantApplicationLabel(application.status, language);
  const { withdraw, withdrawing } = useWithdrawApplication();
  const withdrawable = canWithdrawJobApplication(application.status);
  return (
    <Stack>
      <Facts
        items={[
          {
            label: c.status,
            value: <Pill tone={status.tone}>{status.text}</Pill>,
          },
          {
            label: c.sentOn,
            value: formatMoment(application.submittedAt, language),
          },
        ]}
      />
      <ButtonLink href="/portal/applications" wide>
        {c.all}
      </ButtonLink>
      {!withdrawable ? null : canWithdraw ? (
        <Button
          tone="quiet"
          wide
          icon={Undo2}
          pending={withdrawing}
          onClick={() => void withdraw(application)}
        >
          {c.withdraw}
        </Button>
      ) : (
        <CardHint>{c.onlyPartner}</CardHint>
      )}
    </Stack>
  );
}

function ApplicationForm({
  address,
  partners,
}: {
  address: string;
  /** The people somebody can apply with; null where that is not wanted. */
  partners: OwnApplication["teamMembers"] | null;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const hintId = useId();
  const [coverNote, setCoverNote] = useState("");
  const [together, setTogether] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");

  async function apply() {
    setSending(true);
    setProblem("");
    try {
      await memberApi(address, {
        method: "POST",
        body: { coverNote: coverNote.trim(), applyAsTeam: together },
      });
      notify.success(c.sent);
      refreshMemberData(address, "/api/applications");
    } catch (failure) {
      setProblem(translatePhrase(memberApiMessage(failure), language));
      setSending(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!sending) void apply();
      }}
    >
      <Fields>
        {partners?.length ? (
          <>
            <Segments
              label={c.how}
              value={together ? "together" : "alone"}
              onChange={(value) => setTogether(value === "together")}
              options={[
                { value: "alone", label: c.alone },
                { value: "together", label: c.together },
              ]}
            />
            {together ? (
              <CardHint>
                {c.togetherWith}:{" "}
                {partners
                  .map((partner) =>
                    [
                      partner.fullName,
                      positionLabel(partner.currentPosition, language),
                    ]
                      .filter(Boolean)
                      .join(", "),
                  )
                  .join(" · ")}
              </CardHint>
            ) : null}
          </>
        ) : partners ? (
          <CardHint>
            {c.nobodyYet} <Link href="/portal/team">{c.add}</Link>
          </CardHint>
        ) : null}
        <Field label={c.note} optional>
          {(control) => (
            <textarea
              {...control}
              rows={4}
              maxLength={2000}
              placeholder={c.notePlaceholder}
              value={coverNote}
              disabled={sending}
              onChange={(event) => setCoverNote(event.target.value)}
            />
          )}
        </Field>
        <FormError message={problem} />
        <Button
          type="submit"
          tone="primary"
          wide
          icon={Send}
          pending={sending}
          aria-describedby={hintId}
        >
          {c.apply}
        </Button>
        <div id={hintId}>
          <CardHint>{c.applyHint}</CardHint>
        </div>
      </Fields>
    </form>
  );
}
