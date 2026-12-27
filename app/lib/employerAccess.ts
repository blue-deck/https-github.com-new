export const platformAdminMetadataKey = "bluedeck_admin";

/** Only the server and the database can write this part of an account. */
export function isPlatformAdmin(
  metadata?: Record<string, unknown> | null,
) {
  return metadata?.[platformAdminMetadataKey] === true;
}
