import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { isAppleDevice, openAppleLine } from "./applePushServer";
import type { Language } from "./languages";
import { invitationMail, memberMail, sendMail } from "./mailServer";
import type { NotificationFacts, NotificationKind } from "./notifications";
import {
  messagesWaitingText,
  messageText,
  notificationText,
} from "./notificationTexts";
import { noteFailure } from "./siteErrorsServer";
import { mapWithConcurrency } from "./storageDeletionServer";
import { sendWebPush, type WebPushKeys } from "./webPushServer";

type Device = {
  id: string;
  address: string;
  secrets: { p256dh: string; auth: string };
};

/** What the database hands over: once for every device and email address. */
export type Delivery = {
  id: number;
  userId: string | null;
  device: Device | null;
  email: string | null;
  language: Language;
  unread: number | null;
  notification: {
    kind: NotificationKind;
    subject: string;
    facts: NotificationFacts;
    link: string;
  } | null;
  conversation: {
    id: string;
    name: string;
    count: number;
    text: string;
  } | null;
  invitation: {
    name: string;
    yacht: string;
    position: string;
    link: string;
  } | null;
};

/** What the service worker of a browser and the app on an iPhone read. */
export type PushText = {
  title: string;
  body: string;
  link: string;
  /** A newer message with the same tag replaces the older one. */
  tag: string;
  unread: number;
};

const roundSize = 50;

/**
 * Tells the people concerned as soon as the answer to this request is out.
 * Whatever is left over goes out within a minute (see
 * /api/maintenance/deliveries).
 */
export function deliverSoon(service: SupabaseClient) {
  // For its first seconds Google calls a new address gone. Only the next try,
  // two minutes later, is believed.
  after(() =>
    deliverWaiting(service, Date.now() + 10_000, { forgetsDevices: false }),
  );
}

export async function deliverWaiting(
  service: SupabaseClient,
  deadline: number,
  { forgetsDevices = true } = {},
) {
  const counts = { delivered: 0, waiting: 0 };
  let keys: Keys | null = null;
  while (Date.now() < deadline) {
    const { data, error } = await service.rpc("bluedeck_take_deliveries", {
      p_limit: roundSize,
    });
    if (error) {
      noteFailure("deliveries", "deliveries_not_taken", error);
      break;
    }
    const taken = data as Delivery[];
    if (!taken.length) break;
    keys ??= await loadKeys(service);
    if (!keys) break;

    const { delivered, gone } = await sendOut(taken, keys, deadline);
    const lostDevices = forgetsDevices ? gone : [];
    counts.delivered += delivered.length;
    counts.waiting += taken.length - delivered.length;
    if (delivered.length || lostDevices.length) {
      const finished = await service.rpc("bluedeck_finish_deliveries", {
        p_delivered: delivered,
        p_lost_devices: lostDevices,
      });
      if (finished.error) {
        noteFailure("deliveries", "deliveries_not_finished", finished.error);
        break;
      }
    }
  }
  return counts;
}

type Keys = {
  publicKey: string | null;
  privateKey: string | null;
  mailKey: string | null;
};

async function loadKeys(service: SupabaseClient) {
  const { data, error } = await service.rpc("bluedeck_read_delivery_keys");
  if (error) noteFailure("deliveries", "keys_not_read", error);
  return (data as Keys | null) || null;
}

/** Whether BlueDeck can write emails at the moment. */
export async function sendsEmails(service: SupabaseClient) {
  return Boolean((await loadKeys(service))?.mailKey);
}

async function sendOut(
  taken: Delivery[],
  { publicKey, privateKey, mailKey }: Keys,
  /** What has not started by then comes again in the next round. */
  deadline: number,
) {
  const delivered: number[] = [];
  const gone: string[] = [];
  const mails = new Map<string, Delivery[]>();
  const pushes: Delivery[] = [];
  for (const delivery of taken) {
    const { id, device, email, notification, conversation, invitation } =
      delivery;
    if (!notification && !conversation && !invitation) {
      // Read at the very moment it was handed over: nothing left to tell.
      delivered.push(id);
    } else if (device) {
      pushes.push(delivery);
    } else if (email) {
      // An invitation is an email of its own.
      const key = invitation ? String(id) : email;
      mails.set(key, [...(mails.get(key) || []), delivery]);
    }
  }

  const apple = openAppleLine();
  const push = (delivery: Delivery, { address, secrets }: Device) => {
    const text = pushText(delivery);
    const to = { endpoint: address, ...secrets };
    if (isAppleDevice(address)) return apple.send(to, text, delivery.language);
    if (!publicKey || !privateKey) return "later";
    return sendWebPush(
      to,
      JSON.stringify(text),
      { publicKey, privateKey } satisfies WebPushKeys,
      { subject: text.tag, urgent: Boolean(delivery.conversation) },
    );
  };

  await Promise.all([
    mapWithConcurrency(pushes, 10, async (delivery) => {
      const { device } = delivery;
      if (!device || Date.now() > deadline) return;
      const result = await push(delivery, device);
      if (result === "sent") delivered.push(delivery.id);
      if (result === "gone") gone.push(device.id);
    }).finally(apple.close),
    mapWithConcurrency([...mails.values()], 3, async (together) => {
      const [{ email }] = together;
      if (!email || !mailKey || Date.now() > deadline) return;
      const { result, problem } = await sendMail(
        { to: email, ...mailFor(together) },
        mailKey,
      );
      if (problem) noteFailure("deliveries", `mail_${result}`, problem);
      if (result !== "later") delivered.push(...together.map(({ id }) => id));
    }),
  ]);
  return { delivered, gone };
}

export function pushText(delivery: Delivery): PushText {
  const { conversation, notification, language } = delivery;
  const unread = delivery.unread || 0;
  if (conversation) {
    const { title, body } = messageText(conversation, language);
    const link = `/messages/${conversation.id}`;
    return { title, body, link, tag: link, unread };
  }
  if (!notification) throw new Error("delivery_without_content");
  const { kind, subject, facts, link } = notification;
  return {
    ...notificationText(kind, facts, language),
    link,
    tag: `${kind}:${subject}`,
    unread,
  };
}

export function mailFor(together: Delivery[]) {
  const [{ invitation, language }] = together;
  if (invitation) return invitationMail(invitation, language);
  return memberMail(
    together.map(({ conversation, notification }) => {
      if (conversation) {
        return {
          ...messagesWaitingText(conversation, language),
          link: `/messages/${conversation.id}`,
        };
      }
      if (!notification) throw new Error("delivery_without_content");
      const { kind, facts, link } = notification;
      return { ...notificationText(kind, facts, language), link };
    }),
    language,
  );
}
