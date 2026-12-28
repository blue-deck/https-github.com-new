/**
 * What somebody reads who has tried too often. `seconds` says when they may
 * try again, or 0 where nobody knows.
 */
export function tooManyAttempts(seconds: number, language: "en" | "tr") {
  const minutes = Math.ceil(seconds / 60);
  if (language === "tr") {
    const wait = !minutes
      ? "Lütfen birkaç dakika bekleyip yeniden deneyin."
      : minutes >= 50
        ? "Yaklaşık bir saat sonra yeniden deneyebilirsiniz."
        : minutes > 1
          ? `${minutes} dakika sonra yeniden deneyebilirsiniz.`
          : "Bir dakika sonra yeniden deneyebilirsiniz.";
    return `Çok fazla deneme yapıldı. ${wait}`;
  }
  const wait = !minutes
    ? "Please wait a few minutes and try again."
    : minutes >= 50
      ? "Please try again in about an hour."
      : minutes > 1
        ? `Please try again in ${minutes} minutes.`
        : "Please try again in a minute.";
  return `Too many attempts. ${wait}`;
}
