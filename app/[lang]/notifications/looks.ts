import {
  Anchor,
  BriefcaseBusiness,
  ClipboardCheck,
  ClipboardList,
  EyeOff,
  FileClock,
  Flag,
  Handshake,
  LifeBuoy,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "../../components/ui/Card";
import type { NotificationKind } from "../../lib/notifications";

type Look = { icon: LucideIcon; tone?: Tone };

const looks: Record<NotificationKind, Look> = {
  application_received: { icon: UserRound },
  application_shared: { icon: UsersRound },
  application_decided: { icon: ClipboardCheck },
  application_closed: { icon: ClipboardCheck, tone: "neutral" },
  job_ending: { icon: BriefcaseBusiness, tone: "warning" },
  job_ended: { icon: BriefcaseBusiness, tone: "neutral" },
  job_removed: { icon: BriefcaseBusiness, tone: "danger" },
  job_match: { icon: BriefcaseBusiness },
  crew_invited: { icon: Anchor },
  invitation_answered: { icon: UserRound },
  crew_left: { icon: UserRound, tone: "neutral" },
  crew_removed: { icon: Anchor, tone: "neutral" },
  team_invited: { icon: Handshake },
  team_accepted: { icon: Handshake, tone: "success" },
  checklist_assigned: { icon: ClipboardList },
  checklist_returned: { icon: ClipboardList, tone: "warning" },
  checklist_done: { icon: ClipboardList, tone: "success" },
  checklists_due: { icon: ClipboardList, tone: "warning" },
  document_expiring: { icon: FileClock, tone: "warning" },
  profile_hidden: { icon: EyeOff, tone: "danger" },
  report_received: { icon: Flag, tone: "warning" },
  support_message: { icon: LifeBuoy },
};

export function notificationLook(kind: NotificationKind): Look {
  return looks[kind];
}
