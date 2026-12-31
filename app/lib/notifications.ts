import type { Language } from "./languages";

/** Everything a member is told about; the database makes the entries. */
export type NotificationKind =
  | "crew_invited"
  | "invitation_answered"
  | "crew_left"
  | "crew_removed"
  | "checklist_assigned"
  | "checklist_returned"
  | "checklist_done"
  | "checklists_due"
  | "work_reported"
  | "work_urgent"
  | "work_assigned"
  | "work_noted"
  | "work_done"
  | "work_due"
  | "maintenance_due"
  | "stock_expiring"
  | "document_expiring"
  | "report_received"
  | "support_message";

/** Names, titles and days; the sentence around them is made for the reader. */
export type NotificationFacts = Record<string, string | number | undefined>;

export type NotificationEntry = {
  id: number;
  kind: NotificationKind;
  facts: NotificationFacts;
  /** The page of BlueDeck it is about. */
  link: string;
  at: string;
  read: boolean;
};

export type NotificationList = {
  notifications: NotificationEntry[];
  more: boolean;
};

/** What waits for a member, for the bell and the menu on every page. */
export type UnreadOverview = {
  notifications: number;
  /** Pages with something new; opening one marks it as read. */
  links: string[];
  conversations: number;
  /** The language BlueDeck writes to this member in; empty until known. */
  language: Language | null;
};

/** What a member can switch off in the settings. */
export const notificationTopics = ["yacht", "messages", "documents"] as const;
export type NotificationTopic = (typeof notificationTopics)[number];

export type NotificationSettings = {
  topicsOff: NotificationTopic[];
  byEmail: boolean;
  /** False while BlueDeck has no service that sends emails. */
  sendsEmail: boolean;
  onThisDevice: boolean;
};

export const notificationsAddress = "/api/notifications";
export const unreadAddress = "/api/notifications/unread";
export const notificationSettingsAddress = "/api/notifications/settings";
export const pushDeviceAddress = "/api/notifications/device";

export const notificationPageSize = 30;
