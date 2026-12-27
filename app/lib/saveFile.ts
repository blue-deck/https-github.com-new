/** Hands a finished file to the browser, which stores it in the downloads. */
export function saveFile(file: Blob, fileName: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari asks first and reads the address only after the answer.
  window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
}
