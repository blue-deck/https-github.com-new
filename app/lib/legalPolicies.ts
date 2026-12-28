// Both texts share one version. The database only accepts versions listed in
// private.bluedeck_legal_versions: add the new row in a migration first.
export const privacyPolicyVersion = "2027-01-02";
export const termsOfUseVersion = "2027-01-02";

export type LegalAcceptance = {
  accepted: true;
  privacyVersion: typeof privacyPolicyVersion;
  termsVersion: typeof termsOfUseVersion;
};

export function currentLegalAcceptance(): LegalAcceptance {
  return {
    accepted: true,
    privacyVersion: privacyPolicyVersion,
    termsVersion: termsOfUseVersion,
  };
}

export function isCurrentLegalAcceptance(
  value: unknown,
): value is LegalAcceptance {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).some(
      (key) => !["accepted", "privacyVersion", "termsVersion"].includes(key),
    )
  ) {
    return false;
  }
  return (
    record.accepted === true &&
    record.privacyVersion === privacyPolicyVersion &&
    record.termsVersion === termsOfUseVersion
  );
}
