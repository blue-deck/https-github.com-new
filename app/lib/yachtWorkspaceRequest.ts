import { photoFileLimit } from "./photoFiles";
import { readLimitedForm } from "./requestBodyServer";

export const maximumYachtRequestBytes = photoFileLimit + 16 * 1024;

export class YachtWorkspaceRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}

const fields = new Set([
  "name",
  "yachtType",
  "model",
  "crewSize",
  "flag",
  "photo",
  "removePhoto",
]);

/** The details of a yacht together with its photo. */
export async function readYachtWorkspaceForm(
  request: Request,
): Promise<FormData> {
  const read = await readLimitedForm(request, maximumYachtRequestBytes);
  if (!read.ok) {
    if (read.error === "content-type") {
      throw new YachtWorkspaceRequestError(
        "Submit the yacht details as form data.",
        415,
        "invalid_content_type",
      );
    }
    if (read.error === "too-large") {
      throw new YachtWorkspaceRequestError(
        "The photo must be 4 MB or smaller.",
        413,
        "photo_too_large",
      );
    }
    throw unreadable();
  }
  const { form } = read;
  for (const key of form.keys()) {
    if (
      !fields.has(key) ||
      form.getAll(key).length !== 1 ||
      (key !== "photo" && typeof form.get(key) !== "string")
    ) {
      throw unreadable();
    }
  }
  return form;
}

function unreadable() {
  return new YachtWorkspaceRequestError(
    "The yacht form could not be read. Please try again.",
    400,
    "invalid_form",
  );
}
