import type { ContactLanguage, ContactTopic } from "./contactForm";

/** What somebody wrote on the support page, as an administrator sees it. */
export type SupportMessage = {
  id: string;
  name: string;
  email: string;
  topic: ContactTopic;
  text: string;
  /** The language the support page was in. */
  language: ContactLanguage;
  sentAt: string;
  /** Nobody has opened it yet. */
  fresh: boolean;
};

export type SupportMessageList = { messages: SupportMessage[]; more: boolean };

export const supportMessagesAddress = "/api/admin/contact-messages";

/** How many messages the page shows at first, and adds with every tap. */
export const supportMessageStep = 50;

export const supportMessageActions = ["read", "archive", "restore"] as const;

/** "restore" puts a message from the archive back where it was. */
export type SupportMessageAction = (typeof supportMessageActions)[number];
