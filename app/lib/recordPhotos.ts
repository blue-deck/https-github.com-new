"use client";

import type { NewPhoto } from "../components/ui/NewPhotos";
import { memberApi } from "./memberApi";

/**
 * Stores photos of an entry one after the other. Every photo has an id of its
 * own: whoever tries again after a lost connection adds none of them twice.
 */
export async function sendRecordPhotos(
  yachtId: string,
  workId: string,
  photos: readonly NewPhoto[],
  stage: "before" | "after" = "before",
) {
  for (const { id, file } of photos) {
    const form = new FormData();
    form.set("id", id);
    form.set("workId", workId);
    form.set("stage", stage);
    form.set("photo", file);
    await memberApi(`/api/yachts/${yachtId}/photos`, {
      method: "POST",
      body: form,
    });
  }
}
