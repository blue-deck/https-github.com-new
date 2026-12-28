"use client";

import { useLanguage } from "../../../../components/LanguageProvider";
import { Page, PageHeader } from "../../../../components/ui/Page";
import { Loading } from "../../../../components/ui/State";
import { useAccountAccess } from "../../../../lib/accountAccess";
import { useMemberData } from "../../../../lib/memberApi";
import type { YachtWorkspaceCard } from "../../../../lib/yachtWorkspace";
import { HiringAccountNotice } from "../../HiringAccountNotice";
import { JobPostEditor } from "../JobPostEditor";

const copy = {
  en: {
    back: "My job posts",
    title: "New job post",
    text: "Crew see it as soon as you publish it. You can change it at any time.",
  },
  tr: {
    back: "İlanlarım",
    title: "Yeni iş ilanı",
    text: "Yayınladığınız anda mürettebat görür. İstediğiniz zaman değiştirebilirsiniz.",
  },
};

export function NewJobPost() {
  const c = copy[useLanguage().language];
  const account = useAccountAccess();
  const refused =
    account.status === "ready" && !account.capabilities.canPostJobs;
  // This also sends visitors without a session to the login page.
  const yachts = useMemberData<{ yachts: YachtWorkspaceCard[] }>("/api/yachts");
  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        description={refused ? undefined : c.text}
        back={{ href: "/hiring", label: c.back }}
      />
      {refused ? (
        <HiringAccountNotice />
      ) : account.status === "checking" || yachts.loading ? (
        <Loading rows={5} />
      ) : (
        <JobPostEditor job={null} yachts={yachts.data?.yachts} />
      )}
    </Page>
  );
}
