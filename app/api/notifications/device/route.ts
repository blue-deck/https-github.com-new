import {
  isAppleDevice,
  reachesAppleDevices,
} from "../../../lib/applePushServer";
import { isLanguage } from "../../../lib/languages";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
  type MemberRequest,
} from "../../../lib/memberRequestServer";
import {
  invalidRequest,
  memberActionFailed,
} from "../../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import {
  areWebPushSecrets,
  createWebPushKeys,
  isWebPushEndpoint,
} from "../../../lib/webPushServer";

export const runtime = "nodejs";

/** The key a browser asks its push service with; `app` is for the iPhone. */
export async function GET(request: Request) {
  const access = await openDevices(request);
  if ("response" in access) return access.response;
  const { service } = access.member;

  let keys = await service.rpc("bluedeck_read_delivery_keys");
  if (!keys.error && !keys.data?.publicKey) {
    // The very first device. Of two at the same moment one pair counts.
    const pair = createWebPushKeys();
    const saved = await service.rpc("bluedeck_save_push_keys", {
      p_public_key: pair.publicKey,
      p_private_key: pair.privateKey,
    });
    if (saved.error)
      return memberActionFailed("push_keys_not_saved", saved.error);
    keys = await service.rpc("bluedeck_read_delivery_keys");
  }
  if (keys.error) return memberActionFailed("push_keys_not_read", keys.error);
  return privateNextResponse.json({
    ok: true,
    key: keys.data.publicKey,
    app: reachesAppleDevices(),
  });
}

/** From now on this device is told at once, until somebody signs out here. */
export async function PUT(request: Request) {
  const access = await openDevices(request);
  if ("response" in access) return access.response;
  const { service, user, sessionId } = access.member;

  const body = await readMemberJson(request, 4 * 1_024);
  if ("response" in body) return body.response;
  const { address, p256dh, auth, language } = body.value;
  if (!isLanguage(language) || !areWebPushSecrets(p256dh, auth)) {
    return invalidRequest();
  }
  if (isAppleDevice(address)) {
    if (!reachesAppleDevices()) {
      return apiFailure(
        "Notifications cannot be switched on in the app yet.",
        503,
        "app_push_unavailable",
      );
    }
  } else if (!isWebPushEndpoint(address)) {
    return apiFailure(
      "This browser cannot receive notifications from BlueDeck.",
      400,
      "unknown_push_service",
    );
  }
  const { data, error } = await service.rpc("bluedeck_register_push_device", {
    p_user_id: user.id,
    p_session_id: sessionId,
    p_address: address,
    p_secrets: { p256dh, auth },
    p_language: language,
  });
  if (error) return memberActionFailed("push_device_not_saved", error);
  return data === true
    ? privateNextResponse.json({ ok: true })
    : apiFailure("Login session is invalid.", 401, "invalid_session");
}

export async function DELETE(request: Request) {
  const access = await openDevices(request);
  if ("response" in access) return access.response;
  const { service, user, sessionId } = access.member;

  const { error } = await service.rpc("bluedeck_forget_push_device", {
    p_user_id: user.id,
    p_session_id: sessionId,
  });
  return error
    ? memberActionFailed("push_device_not_removed", error)
    : privateNextResponse.json({ ok: true });
}

async function openDevices(
  request: Request,
): Promise<{ member: MemberRequest } | { response: Response }> {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const limited = memberRateLimit(
    `notifications:device:${member.user.id}`,
    120,
    10 * 60 * 1_000,
  );
  return limited ? { response: limited } : { member };
}
