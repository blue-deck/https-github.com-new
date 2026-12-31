import {
  Anchor,
  Bell,
  ClipboardList,
  Cog,
  FileClock,
  Flag,
  LifeBuoy,
  MessageSquareText,
  Package,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "../../components/ui/Card";
import type { NotificationKind } from "../../lib/notifications";

type Look = { icon: LucideIcon; tone?: Tone };

const looks: Record<NotificationKind, Look> = {
  crew_invited: { icon: Anchor },
  invitation_answered: { icon: UserRound },
  crew_left: { icon: UserRound, tone: "neutral" },
  crew_removed: { icon: Anchor, tone: "neutral" },
  checklist_assigned: { icon: ClipboardList },
  checklist_returned: { icon: ClipboardList, tone: "warning" },
  checklist_done: { icon: ClipboardList, tone: "success" },
  checklists_due: { icon: ClipboardList, tone: "warning" },
  work_reported: { icon: Wrench },
  work_urgent: { icon: Wrench, tone: "danger" },
  work_assigned: { icon: Wrench },
  work_noted: { icon: MessageSquareText },
  work_done: { icon: Wrench, tone: "success" },
  work_due: { icon: Wrench, tone: "warning" },
  maintenance_due: { icon: Cog, tone: "warning" },
  stock_expiring: { icon: Package, tone: "warning" },
  document_expiring: { icon: FileClock, tone: "warning" },
  report_received: { icon: Flag, tone: "warning" },
  support_message: { icon: LifeBuoy },
};

/** An entry of another version than this page has the plain bell. */
export function notificationLook(kind: NotificationKind): Look {
  return looks[kind] ?? { icon: Bell, tone: "neutral" };
}
