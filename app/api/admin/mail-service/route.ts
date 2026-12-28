import { administratorFailure } from "../../../lib/administratorServer";
import { isPlatformAdmin } from "../../../lib/employerAccess";
import { isLanguage, type Language } from "../../../lib/i18n";
import { sendMail, memberMail } from "../../../lib/mailServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
  type MemberRequest,
} from "../../../lib/memberRequestServer";
import { invalidRequest } from "../../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

/** Whether BlueDeck can send notifications by e-mail. */
export async function GET(request: Request) {
  const access = await openMailService(request);
  if ("response" in access) return access.response;
  const { data, error } = await access.member.service.rpc(
    "bluedeck_read_delivery_keys",
  );
  return error
    ? administratorFailure("mail_service_not_read", error)
    : privateNextResponse.json({ ok: true, active: Boolean(data?.mailKey) });
}

/** Keeps the key of the mail service once an e-mail has gone out with it. */
export async function PUT(request: Request) {
  const access = await openMailService(request);
  if ("response" in access) return access.response;
  const { member } = access;

  const body = await readMemberJson(request, 2 * 1_024);
  if ("response" in body) return body.response;
  const { key, language } = body.value;
  const mailKey = typeof key === "string" ? key.trim() : "";
  if (!isLanguage(language) || !member.user.email) return invalidRequest();
  if (!/^[\x21-\x7e]{20,300}$/.test(mailKey)) {
    return apiFailure("Enter the whole key.", 400, "invalid_key");
  }

  const trial = await sendMail(
    { to: member.user.email, ...trialMail(language) },
    mailKey,
  );
  if (trial.result !== "sent") {
    return trial.reason
      ? apiFailure(trial.reason, 400, "mail_refused")
      : apiFailure("The mail service did not answer.", 503, "mail_not_sent");
  }
  return save(member, mailKey);
}

/** From now on nothing goes out by e-mail. */
export async function DELETE(request: Request) {
  const access = await openMailService(request);
  return "response" in access ? access.response : save(access.member, null);
}

async function save(member: MemberRequest, key: string | null) {
  const { error } = await member.service.rpc("bluedeck_save_mail_key", {
    p_admin_user_id: member.user.id,
    p_key: key,
  });
  return error
    ? administratorFailure("mail_key_not_saved", error)
    : privateNextResponse.json({ ok: true, active: Boolean(key) });
}

async function openMailService(
  request: Request,
): Promise<{ member: MemberRequest } | { response: Response }> {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  if (!isPlatformAdmin(member.user.app_metadata)) {
    return {
      response: administratorFailure("mail_service", { code: "42501" }),
    };
  }
  const limited = memberRateLimit(
    `admin-mail-service:${member.user.id}`,
    30,
    10 * 60 * 1_000,
  );
  return limited ? { response: limited } : { member };
}

function trialMail(language: Language) {
  return memberMail(
    [
      language === "tr"
        ? {
            title: "E-posta bildirimleri çalışıyor",
            body: "BlueDeck artık üyelerine e-posta ile de haber verebiliyor.",
            link: "/admin",
          }
        : {
            title: "E-mail notifications work",
            body: "BlueDeck can now also reach its members by e-mail.",
            link: "/admin",
          },
    ],
    language,
  );
}
