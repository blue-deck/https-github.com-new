"use client";

import { ShipWheel } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CrewProfileView } from "../../../components/CrewCandidatePresentation";
import { crewAvailabilityLabel } from "../../../components/crewProfileTexts";
import { CrewPortalAccessLink } from "../../../components/CrewPortalAccessLink";
import { InviteToYachtDialog } from "../../../components/invitations/InviteToYachtDialog";
import { useLanguage } from "../../../components/LanguageProvider";
import { BlockedNote } from "../../../components/safety/BlockedNote";
import { SafetyActions } from "../../../components/safety/SafetyActions";
import { useOwnBlock } from "../../../components/safety/useBlocking";
import { SaveButton } from "../../../components/SaveButton";
import { Button } from "../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  Facts,
} from "../../../components/ui/Card";
import { ActionRow, BackLink, Stack } from "../../../components/ui/Page";
import { useAccountAccess } from "../../../lib/accountAccess";
import {
  isCrewPersonalDetails,
  type CrewPersonalDetails,
} from "../../../lib/crewPersonalDetails";
import type { DiscoverableCrewProfile } from "../../../lib/findCrewData";
import { supabase } from "../../../lib/supabase";

const copy = {
  en: {
    back: "Find crew",
    contact: "Contact",
    available: "Can start",
    notProvided: "Not provided",
    cv: "Open CV",
    noCv: "This CV cannot be opened at the moment.",
    invite: "Invite to my yacht",
    cvNote:
      "The full name, contact details and work history are in the CV. Documents are never shown here.",
    personalDetailsHidden:
      "Height, weight, marital status and similar details are shown only to captain and yacht accounts.",
    logIn: "Log in",
    blocked: "You blocked this person. You cannot invite or write to them.",
  },
  tr: {
    back: "Mürettebat Bul",
    contact: "İletişim",
    available: "İşe başlayabilir",
    notProvided: "Belirtilmedi",
    cv: "CV’yi aç",
    noCv: "Bu CV şu anda açılamıyor.",
    invite: "Yatıma davet et",
    cvNote:
      "Tam ad, iletişim bilgileri ve iş geçmişi CV’de yer alır. Belgeler burada gösterilmez.",
    personalDetailsHidden:
      "Boy, kilo, medeni durum ve benzeri bilgiler yalnızca kaptan ve yat hesaplarına gösterilir.",
    logIn: "Giriş yap",
    blocked: "Bu kişiyi engellediniz. Davet gönderemez ve yazışamazsınız.",
  },
};

/** Loads the details the server releases only to accounts that can hire. */
function useCrewPersonalDetails(crewId: string) {
  const account = useAccountAccess();
  const allowed = account.capabilities?.canSeeCrewPersonalDetails === true;
  const [loaded, setLoaded] = useState<{
    key: string;
    details: CrewPersonalDetails;
  } | null>(null);
  const key = allowed ? `${account.userId}:${crewId}` : "";

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();

    async function loadDetails() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token || controller.signal.aborted) return;
      const response = await fetch(
        `/api/find-crew/${encodeURIComponent(crewId)}/details`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
          signal: controller.signal,
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        details?: unknown;
      } | null;
      if (response.ok && isCrewPersonalDetails(payload?.details)) {
        setLoaded({ key, details: payload.details });
      }
    }

    // The rest of the profile stays readable when these details do not load.
    loadDetails().catch(() => undefined);
    return () => controller.abort();
  }, [crewId, key]);

  return {
    details: key && loaded?.key === key ? loaded.details : null,
    hidden:
      account.status === "signed-out" ||
      (account.status === "ready" && !allowed),
    signedOut: account.status === "signed-out",
  };
}

export function PublicCrewProfile({
  profile,
}: {
  profile: DiscoverableCrewProfile;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const account = useAccountAccess();
  const personal = useCrewPersonalDetails(profile.crewId);
  const [inviting, setInviting] = useState(false);
  const page = `/find-crew/${encodeURIComponent(profile.crewId)}`;
  const subject = { kind: "crew", id: profile.crewId } as const;
  const blockId = useOwnBlock(subject);
  const own =
    account.capabilities?.crewId.toUpperCase() === profile.crewId.toUpperCase();

  return (
    <section
      data-i18n-ignore
      aria-labelledby="crew-profile-heading"
      className="border-b border-slate-200 bg-slate-50/70"
    >
      <div className="bd-page-frame bd-page-gutter mx-auto w-full max-w-7xl px-5 py-6 sm:px-8 lg:px-10 lg:py-8">
        <BackLink href="/find-crew" label={c.back} />
        <CrewProfileView
          profile={profile}
          personal={personal.details}
          nameHidden
          personalNote={
            personal.hidden ? (
              <CardHint>
                {c.personalDetailsHidden}
                {personal.signedOut ? (
                  <>
                    {" "}
                    <Link
                      href={`/login?next=${encodeURIComponent(page)}`}
                      className="bd-focus font-bold text-cyan-800 underline underline-offset-4"
                    >
                      {c.logIn}
                    </Link>
                  </>
                ) : null}
              </CardHint>
            ) : null
          }
          actions={
            <Card title={c.contact}>
              <CardBody>
                {blockId ? (
                  <BlockedNote blockId={blockId}>{c.blocked}</BlockedNote>
                ) : (
                  <Stack>
                    <Facts
                      items={[
                        {
                          label: c.available,
                          value: profile.availabilityStatus
                            ? crewAvailabilityLabel(
                                profile.availabilityStatus,
                                language,
                              )
                            : c.notProvided,
                        },
                      ]}
                    />
                    <ActionRow>
                      {profile.portalAvailable && profile.publicCrewId ? (
                        <CrewPortalAccessLink
                          publicCrewId={profile.publicCrewId}
                          returnCrewId={profile.crewId}
                        >
                          {c.cv}
                        </CrewPortalAccessLink>
                      ) : null}
                      {account.capabilities?.canManageYachts &&
                      profile.publicCrewId ? (
                        <Button
                          icon={ShipWheel}
                          onClick={() => setInviting(true)}
                        >
                          {c.invite}
                        </Button>
                      ) : null}
                      <SaveButton kind="crew" id={profile.crewId} page={page} />
                    </ActionRow>
                    <CardHint>
                      {profile.portalAvailable ? c.cvNote : c.noCv}
                    </CardHint>
                  </Stack>
                )}
              </CardBody>
              {own || account.status === "checking" ? null : (
                <CardFooter>
                  <SafetyActions subject={subject} blocked={Boolean(blockId)} />
                </CardFooter>
              )}
            </Card>
          }
        />
      </div>
      {inviting ? (
        <InviteToYachtDialog
          crewId={profile.publicCrewId}
          name={profile.displayName}
          position={profile.currentPosition}
          onClose={() => setInviting(false)}
        />
      ) : null}
    </section>
  );
}
