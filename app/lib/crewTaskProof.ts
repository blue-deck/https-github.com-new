import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChecklistTaskRecord } from "./checklists";
import { databaseRefused } from "./databaseAnswers";
import { createSafeStoragePath } from "./storage";

const bucket = "task-photos";

/**
 * Stores a photo as proof of a finished task and returns its place. Nothing
 * stays behind when the task cannot be changed; a photo it replaces goes.
 */
export async function saveCrewTaskProof(
  client: Pick<SupabaseClient, "from" | "storage">,
  yachtId: string,
  task: Pick<ChecklistTaskRecord, "id" | "beforePhotoPath" | "afterPhotoPath">,
  photo: File,
) {
  const files = client.storage.from(bucket);
  const path = createSafeStoragePath(`${yachtId}/${task.id}`, photo, "after");
  const upload = await files.upload(path, photo, { contentType: photo.type });
  if (upload.error) throw upload.error;

  const answer = await client
    .from("yacht_checklist_items")
    .update({
      note: JSON.stringify({
        ...(task.beforePhotoPath
          ? { before_photo_url: task.beforePhotoPath }
          : {}),
        after_photo_url: path,
      }),
    })
    .eq("id", task.id)
    .select("id")
    .maybeSingle();
  if (answer.error || !answer.data) {
    // Without an answer the task may show this photo already.
    if (!answer.error || databaseRefused(answer)) await files.remove([path]);
    throw answer.error || new Error("The proof photo could not be saved.");
  }

  // The older photo is no longer shown anywhere. If this fails, it goes
  // together with the checklist after its storage period.
  if (task.afterPhotoPath && task.afterPhotoPath !== task.beforePhotoPath) {
    await files.remove([task.afterPhotoPath]).catch(() => null);
  }
  return path;
}
