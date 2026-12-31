import { isInApp } from "./appShell";
import { isIPhoneOrIPad } from "./deviceKind";
import { confirmAction } from "./feedback";
import { readLanguage } from "./languageStore";

const readyQuestion = {
  en: { title: "Your file is ready", confirmLabel: "Save" },
  tr: { title: "Dosyanız hazır", confirmLabel: "Kaydet" },
};

/**
 * Hands a finished file to the member. An iPhone or iPad opens its share
 * sheet, where the file can be kept, printed or sent; every other device
 * downloads it, and the app shows what it has downloaded. Answers false when
 * the member did not take it.
 */
export async function saveFile(blob: Blob, fileName: string) {
  const file = new File([blob], fileName, { type: blob.type });
  const shares = isIPhoneOrIPad() && !isInApp();
  if (!shares || !navigator.canShare?.({ files: [file] })) {
    download(blob, fileName);
    return true;
  }
  let outcome = await share(file);
  if (outcome === "too late") {
    const wanted = await confirmAction({
      ...readyQuestion[readLanguage()],
      message: fileName,
      tone: "default",
    });
    if (!wanted) return false;
    outcome = await share(file);
  }
  if (outcome !== "taken" && outcome !== "closed") download(blob, fileName);
  return outcome !== "closed";
}

async function share(file: File) {
  try {
    await navigator.share({ files: [file] });
    return "taken";
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "AbortError") return "closed";
    // It has to follow a tap closely, and some files take their time.
    return name === "NotAllowedError" ? "too late" : "failed";
  }
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari asks first and reads the address only after the answer.
  window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
}
