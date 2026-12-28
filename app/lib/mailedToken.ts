/**
 * What a mailed link can prove itself with: `{{ .TokenHash }}` in a mail of
 * the sign-in service. It is a SHA-224, so it has 56 digits; 64 would be a
 * SHA-256.
 */
export function isMailedToken(text: string) {
  return /^(?:[a-f0-9]{56}|[a-f0-9]{64})$/i.test(text);
}
