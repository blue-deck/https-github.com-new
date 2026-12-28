export const maximumJobSalaryAmount = 1_000_000;

/**
 * @param {string} value
 * @returns {string}
 */
export function normalizeJobSalaryAmountInput(value) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";

  const normalizedDigits = digits.replace(/^0+(?=\d)/, "");
  const amount = Number(normalizedDigits);
  const boundedAmount =
    Number.isSafeInteger(amount) && amount <= maximumJobSalaryAmount
      ? amount
      : maximumJobSalaryAmount;
  return formatJobSalaryAmountInput(boundedAmount);
}

/**
 * Forms keep an amount as "3.000"; an English page shows it as "3,000".
 *
 * @param {number | string | null | undefined} value
 * @param {"en" | "tr"} [language]
 * @returns {string}
 */
export function formatJobSalaryAmountInput(value, language = "tr") {
  const amount =
    typeof value === "string"
      ? parseJobSalaryAmountInput(normalizeJobSalaryAmountInput(value))
      : value;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
    return "";
  }

  const digits = String(Math.trunc(amount));
  return digits.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    language === "en" ? "," : ".",
  );
}

/**
 * @param {string} value
 * @returns {number | null}
 */
export function parseJobSalaryAmountInput(value) {
  const displayValue = value.trim();
  if (!displayValue) return null;
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(displayValue)) return null;

  const normalized = displayValue.replace(/\./g, "");
  const amount = Number(normalized);
  return Number.isSafeInteger(amount) &&
    amount >= 0 &&
    amount <= maximumJobSalaryAmount
    ? amount
    : null;
}
