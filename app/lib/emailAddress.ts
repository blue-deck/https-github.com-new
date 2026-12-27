/** True for something mail can be sent to; the mail itself is the real test. */
export function isEmailAddress(value: string) {
  return value.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
