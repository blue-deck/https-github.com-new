import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  otherWorkExperienceMarker,
  splitExperienceDescription,
} from "./crewCvFormat";
import { parseCrewDiscoverySettings } from "./crewDiscovery";
import type { MemberBlock } from "./memberSubjects";
import type { ConversationOccasion, Message } from "./messages";

/** Long enough to fetch every file one after another on a slow connection. */
const linkSeconds = 60 * 60;

type StoredFile = { bucket: string; path: string };

/** Everything BlueDeck holds about one member, with links to the files. */
export async function loadAccountCopy(
  service: SupabaseClient,
  userId: string,
): Promise<Record<string, unknown>> {
  const { data, error } = await service.rpc("bluedeck_export_account", {
    p_user_id: userId,
  });
  if (error) throw error;
  if (!isRecord(data)) throw new Error("There is no such account.");

  if (isRecord(data.profile)) data.profile = readableProfile(data.profile);
  if (Array.isArray(data.experiences)) {
    data.experiences = data.experiences.filter(isRecord).map(readableWork);
  }
  if (Array.isArray(data.conversations)) {
    data.conversations = data.conversations.map(readableConversation);
  }
  if (Array.isArray(data.blockedPeople)) {
    data.blockedPeople = data.blockedPeople.map(readableBlock);
  }

  const files = new Map<string, StoredFile[]>();
  visitFiles(data, (file) => {
    files.set(file.bucket, [...(files.get(file.bucket) || []), file]);
    return file;
  });
  const links = new Map<string, string>();
  for (const [bucket, stored] of files) {
    const paths = [...new Set(stored.map((file) => file.path))];
    const signed = await service.storage
      .from(bucket)
      .createSignedUrls(paths, linkSeconds);
    if (signed.error) throw signed.error;
    for (const { path, signedUrl } of signed.data) {
      if (path && signedUrl) links.set(`${bucket}/${path}`, signedUrl);
    }
  }
  return visitFiles(data, ({ bucket, path }) => {
    const url = links.get(`${bucket}/${path}`);
    return url ? { url, extension: fileExtension(path) } : null;
  }) as Record<string, unknown>;
}

/** Availability is written into the notes in a form only the site reads. */
function readableProfile({ notes, ...profile }: Record<string, unknown>) {
  const settings = parseCrewDiscoverySettings(text(notes));
  return {
    ...profile,
    availability: settings.availabilityStatus,
    preferredLocations: settings.preferredLocations,
    preferredEmployment: settings.employmentTypes,
  };
}

/** Older entries keep the details of the yacht inside the description. */
function readableWork({ yacht, ...work }: Record<string, unknown>) {
  const { description, meta } = splitExperienceDescription(
    text(work.description),
  );
  const yachtType = work.yachtType || meta.yacht_type || null;
  const ashore = yachtType === otherWorkExperienceMarker;
  return {
    [ashore ? "workplace" : "yacht"]: yacht,
    ...work,
    yachtType: ashore ? null : yachtType,
    yachtSize: work.yachtSize || meta.yacht_size || null,
    program: work.program || meta.yacht_program || null,
    location: work.location || meta.location || null,
    description,
  };
}

/** The two sides of a conversation by name instead of by number. */
function readableConversation({
  with: person,
  about,
  messages,
}: {
  with: string;
  about: ConversationOccasion | null;
  messages: Message[];
}) {
  return {
    person,
    job: about?.kind === "job" ? about.title : null,
    jobNumber: about?.kind === "job" ? about.number : null,
    yacht: about?.kind === "yacht" ? about.name : null,
    messages: messages.map(({ mine, text: message, at }) => ({
      writtenBy: mine ? "me" : person,
      message,
      sentAt: at,
    })),
  };
}

function readableBlock({ knownAs, since }: MemberBlock) {
  switch (knownAs.kind) {
    case "crew":
      return { crewId: knownAs.crewId, position: knownAs.position, since };
    case "job":
      return { job: knownAs.title, jobNumber: knownAs.number, since };
    case "person":
      return { person: knownAs.name, since };
  }
}

/** Replaces every stored file in the data with what the callback returns. */
function visitFiles(
  value: unknown,
  replace: (file: StoredFile) => unknown,
): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => visitFiles(entry, replace));
  }
  if (!isRecord(value)) return value;
  if (typeof value.bucket === "string" && typeof value.path === "string") {
    return replace({ bucket: value.bucket, path: value.path });
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      visitFiles(entry, replace),
    ]),
  );
}

function fileExtension(path: string) {
  return /\.([a-z0-9]{1,5})$/i.exec(path)?.[1].toLowerCase() || "";
}

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
