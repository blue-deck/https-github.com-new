import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import type { Language } from "./languages";
import { loadPublicJobPost } from "./jobPostsServer";
import { invitationMail, memberMail, sendMail } from "./mailServer";
import type { NotificationFacts, NotificationKind } from "./notifications";
import {
  messagesWaitingText,
  messageText,
  notificationText,
} from "./notificationTexts";
import {
  matchesPublicJobSearch,
  parsePublicJobSearchParams,
} from "./publicJobSearch";
import { publicJobSearchTaxonomy } from "./publicJobSearchConfig";
import { noteFailure } from "./siteErrorsServer";
import { mapWithConcurrency } from "./storageDeletionServer";
import { sendWebPush, type WebPushKeys } from "./webPushServer";

/** What the database hands over: once for every device and e-mail address. */
export type Delivery = {
  id: number;
  userId: string | null;
  device: {
    id: string;
    address: string;
    secrets: { p256dh: string; auth: string };
  } | null;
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

/** What the service worker of a browser reads (public/sw.js). */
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
  after(() => deliverWaiting(service, Date.now() + 10_000));
}

export async function deliverWaiting(
  service: SupabaseClient,
  deadline: number,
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

    const { delivered, lostDevices } = await sendOut(taken, keys, deadline);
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

/** Whether BlueDeck can write e-mails at the moment. */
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
  const lostDevices: string[] = [];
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
      // An invitation is an e-mail of its own.
      const key = invitation ? String(id) : email;
      mails.set(key, [...(mails.get(key) || []), delivery]);
    }
  }

  await Promise.all([
    mapWithConcurrency(pushes, 10, async (delivery) => {
      const { device } = delivery;
      if (!device || !publicKey || !privateKey || Date.now() > deadline) return;
      const text = pushText(delivery);
      const result = await sendWebPush(
        { endpoint: device.address, ...device.secrets },
        JSON.stringify(text),
        { publicKey, privateKey } satisfies WebPushKeys,
        { subject: text.tag, urgent: Boolean(delivery.conversation) },
      );
      if (result === "sent") delivered.push(delivery.id);
      if (result === "gone") lostDevices.push(device.id);
    }),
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
  return { delivered, lostDevices };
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

/** Tells members whose search a newly published job post fits. */
export async function announceNewJobPosts(service: SupabaseClient) {
  const { data, error } = await service.rpc("bluedeck_unmatched_job_posts");
  if (error) {
    noteFailure("deliveries", "new_job_posts_not_read", error);
    return;
  }
  const { jobPostIds, searches } = data as {
    jobPostIds: string[];
    searches: Array<{ search: string; userIds: string[] }>;
  };
  for (const jobPostId of jobPostIds) {
    const job = await loadPublicJobPost(jobPostId);
    // Taken offline in the meantime: nobody has to hear about it. A failure
    // leaves the post for the next round.
    if (!job.ok && job.status !== 404) continue;
    const people = job.ok
      ? searches.flatMap(({ search, userIds }) => {
          const wanted = parsePublicJobSearchParams(
            new URLSearchParams(search),
            publicJobSearchTaxonomy,
          );
          return wanted.ok && matchesPublicJobSearch(job.job, wanted.filters)
            ? userIds
            : [];
        })
      : [];
    const noted = await service.rpc("bluedeck_note_job_matches", {
      p_job_post_id: jobPostId,
      p_user_ids: [...new Set(people)],
    });
    if (noted.error)
      noteFailure("deliveries", "job_match_not_noted", noted.error);
  }
}
