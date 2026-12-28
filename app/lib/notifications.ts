import type { Language } from "./languages";

/** Everything a member is told about; the database makes the entries. */
export type NotificationKind =
  | "application_received"
  | "application_shared"
  | "application_decided"
  | "application_closed"
  | "job_ending"
  | "job_ended"
  | "job_removed"
  | "job_match"
  | "crew_invited"
  | "invitation_answered"
  | "crew_left"
  | "crew_removed"
  | "team_invited"
  | "team_accepted"
  | "checklist_assigned"
  | "checklist_returned"
  | "checklist_done"
  | "checklists_due"
  | "document_expiring"
  | "profile_hidden"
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
export const notificationTopics = [
  "work",
  "yacht",
  "messages",
  "documents",
] as const;
export type NotificationTopic = (typeof notificationTopics)[number];

export type JobAlert = {
  id: string;
  /** The search as it stands in the address of the job page. */
  search: string;
};

export type NotificationSettings = {
  topicsOff: NotificationTopic[];
  byEmail: boolean;
  /** False while BlueDeck has no service that sends e-mails. */
  sendsEmail: boolean;
  onThisDevice: boolean;
  jobAlerts: JobAlert[];
};

export const notificationsAddress = "/api/notifications";
export const unreadAddress = "/api/notifications/unread";
export const notificationSettingsAddress = "/api/notifications/settings";
export const pushDeviceAddress = "/api/notifications/device";
export const jobAlertsAddress = "/api/job-alerts";

export const notificationPageSize = 30;
