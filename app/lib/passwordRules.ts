export const passwordRules = ["length", "letters", "digit", "symbol"] as const;
export type PasswordRule = (typeof passwordRules)[number];

/** The sign-in service counts bytes here, not characters. */
const maximumPasswordBytes = 72;

// The same characters as in the settings of the sign-in service.
const checks: Record<PasswordRule, (password: string) => boolean> = {
  length: (password) =>
    password.length >= 8 &&
    new TextEncoder().encode(password).length <= maximumPasswordBytes,
  letters: (password) => /[a-z]/.test(password) && /[A-Z]/.test(password),
  digit: (password) => /[0-9]/.test(password),
  symbol: (password) => /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/.test(password),
};

export function meetsPasswordRule(password: string, rule: PasswordRule) {
  return checks[rule](password);
}

export function isStrongPassword(password: string) {
  return passwordRules.every((rule) => checks[rule](password));
}
