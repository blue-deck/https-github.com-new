"use client";

import { Pencil, ShipWheel } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CrewProfileView } from "../../../components/CrewProfileView";
import { InviteToYachtDialog } from "../../../components/invitations/InviteToYachtDialog";
import { useLanguage } from "../../../components/LanguageProvider";
import {
  OpenCvButton,
  useCrewCvAccess,
} from "../../../components/OpenCvButton";
import { BlockedNote } from "../../../components/safety/BlockedNote";
import { SafetyActions } from "../../../components/safety/SafetyActions";
import { useOwnBlock } from "../../../components/safety/useBlocking";
import { SaveButton } from "../../../components/SaveButton";
import { areas } from "../../../components/site/areas";
import { SiteFooter } from "../../../components/site/SiteFooter";
import { Button, ButtonLink } from "../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
} from "../../../components/ui/Card";
import { ActionRow, BackLink, Page, Stack } from "../../../components/ui/Page";
import { useAccountAccess } from "../../../lib/accountAccess";
import type { CrewPersonalDetails } from "../../../lib/crewPersonalDetails";
import type { DiscoverableCrewProfile } from "../../../lib/findCrewData";
import { memberApi } from "../../../lib/memberApi";

const copy = {
  en: {
    invite: "Invite to my yacht",
    edit: "Edit my profile",
    inCv: "The full name, contact details and work history are in the CV.",
    whoOpensCv:
      "The full name, contact details and work history are in the CV. It opens for you when this person applies to one of your job posts.",
    noCv: "This CV cannot be opened at the moment.",
    personalDetailsHidden:
      "Height, weight, marital status and similar details are shown only to captain and yacht accounts.",
    personalDetailsLost:
      "Height, weight and similar details could not be loaded just now.",
    logIn: "Log in",
    blocked: "You blocked this person. You cannot invite or write to them.",
  },
  tr: {
    invite: "Yatıma davet et",
    edit: "Profilimi düzenle",
    inCv: "Tam ad, iletişim bilgileri ve iş geçmişi CV’de yer alır.",
    whoOpensCv:
      "Tam ad, iletişim bilgileri ve iş geçmişi CV’de yer alır. CV, bu kişi ilanınıza başvurduğunda size açılır.",
    noCv: "Bu CV şu anda açılamıyor.",
    personalDetailsHidden:
      "Boy, kilo, medeni durum ve benzeri bilgiler yalnızca kaptan ve yat hesaplarına gösterilir.",
    personalDetailsLost: "Boy, kilo ve benzeri bilgiler şu anda yüklenemedi.",
    logIn: "Giriş yap",
    blocked: "Bu kişiyi engellediniz. Davet gönderemez ve yazışamazsınız.",
  },
};

/**
 * What the server tells only accounts that can hire. It belongs to somebody
 * else, so nothing of it is kept on this device.
 */
function useCrewPersonalDetails(crewId: string) {
  const { userId, capabilities } = useAccountAccess();
  const key = capabilities?.canSeeCrewPersonalDetails
    ? `${userId} ${crewId}`
    : "";
  const [answer, setAnswer] = useState<{
    key: string;
    details: CrewPersonalDetails | null;
  } | null>(null);

  useEffect(() => {
    if (!key) return;
    let shown = true;
    memberApi<{ details: CrewPersonalDetails }>(
      `/api/find-crew/${encodeURIComponent(crewId)}/details`,
    ).then(
      ({ details }) => {
        if (shown) setAnswer({ key, details });
      },
      () => {
        if (shown) setAnswer({ key, details: null });
      },
    );
    return () => {
      shown = false;
    };
  }, [crewId, key]);

  const known = key && answer?.key === key ? answer : null;
  return { details: known?.details, lost: known?.details === null };
}

/** Somebody in Find Crew, as everybody can see them. */
export function PublicCrewProfile({
  profile,
}: {
  profile: DiscoverableCrewProfile;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { status, capabilities } = useAccountAccess();
  const { details, lost } = useCrewPersonalDetails(profile.crewId);
  const [inviting, setInviting] = useState(false);
  const { publicCrewId, crewId } = profile;
  const cvAccess = useCrewCvAccess(publicCrewId);
  const page = `/find-crew/${encodeURIComponent(crewId)}`;
  const subject = { kind: "crew", id: crewId } as const;
  const blockId = useOwnBlock(subject);
  const own = capabilities?.crewId.toUpperCase() === crewId.toUpperCase();
  const signedOut = status === "signed-out";

  return (
    <>
      <Page>
        <BackLink href={areas.crew.href} label={areas.crew[language]} />
        <CrewProfileView
          nameHidden
          profile={profile}
          personal={details}
          personalNote={
            lost ? (
              <CardHint>{c.personalDetailsLost}</CardHint>
            ) : signedOut ||
              (capabilities && !capabilities.canSeeCrewPersonalDetails) ? (
              <CardHint>
                {c.personalDetailsHidden}
                {signedOut ? (
                  <>
                    {" "}
                    <Link href={`/login?next=${encodeURIComponent(page)}`}>
                      {c.logIn}
                    </Link>
                  </>
                ) : null}
              </CardHint>
            ) : null
          }
          sideStays
          side={
            <Card>
              <CardBody>
                {blockId ? (
                  <BlockedNote blockId={blockId}>{c.blocked}</BlockedNote>
                ) : (
                  <Stack>
                    <ActionRow>
                      {publicCrewId ? (
                        <OpenCvButton crewId={publicCrewId} />
                      ) : null}
                      {own ? (
                        <ButtonLink href={areas.profile.href} icon={Pencil}>
                          {c.edit}
                        </ButtonLink>
                      ) : null}
                      {capabilities?.canManageYachts && publicCrewId ? (
                        <Button
                          icon={ShipWheel}
                          onClick={() => setInviting(true)}
                        >
                          {c.invite}
                        </Button>
                      ) : null}
                      <SaveButton kind="crew" id={crewId} page={page} />
                    </ActionRow>
                    <CardHint>
                      {!publicCrewId
                        ? c.noCv
                        : cvAccess === "pricing" && capabilities?.canPostJobs
                          ? c.whoOpensCv
                          : c.inCv}
                    </CardHint>
                  </Stack>
                )}
              </CardBody>
              {own || status === "checking" ? null : (
                <CardFooter>
                  <SafetyActions subject={subject} blocked={Boolean(blockId)} />
                </CardFooter>
              )}
            </Card>
          }
        />
      </Page>
      <SiteFooter />
      {inviting ? (
        <InviteToYachtDialog
          crewId={publicCrewId}
          name={profile.displayName}
          position={profile.currentPosition}
          onClose={() => setInviting(false)}
        />
      ) : null}
    </>
  );
}
