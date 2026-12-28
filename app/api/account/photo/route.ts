import { logAccountFailure } from "../../../lib/accountServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
  type MemberRequest,
} from "../../../lib/memberRequestServer";
import { crewPhotoLink } from "../../../lib/photoLinksServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const dynamic = "force-dynamic";

/** Shows a photo that was just stored, in the menu and on the profile. */
export async function PUT(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const { path } = body.value;
  if (typeof path !== "string" || !path || path.length > 1_024) {
    return apiFailure("Choose a photo.", 400, "invalid_photo");
  }
  return changePhoto(member, path);
}

export async function DELETE(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  return changePhoto(member, "");
}

async function changePhoto({ service, user }: MemberRequest, path: string) {
  const limited = memberRateLimit(`own-photo:${user.id}`, 30, 600_000);
  if (limited) return limited;

  const { data, error } = await service.rpc("bluedeck_change_own_photo", {
    p_user_id: user.id,
    p_path: path,
  });
  if (error) {
    logAccountFailure("photo_not_changed", error);
    return apiFailure("Your photo could not be saved. Please try again.", 500);
  }
  if (data !== true) {
    return apiFailure("Choose a photo.", 400, "invalid_photo");
  }
  return privateNextResponse.json({
    ok: true,
    photo: crewPhotoLink(path, [user.id]),
  });
}
