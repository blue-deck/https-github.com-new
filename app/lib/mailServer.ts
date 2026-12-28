import "server-only";

import { openedFromNews } from "./deviceNews";
import type { Language } from "./languages";
import { absoluteSiteUrl } from "./site";
import { positionLabel } from "./yachtLabels";

/**
 * E-mails go out through Brevo, the service that also sends the sign-up
 * e-mails. An administrator enters the key on the page for it.
 */

export type Mail = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

/** "refused": this e-mail can never be sent. "later": try once more. */
export type MailResult = {
  result: "sent" | "refused" | "later";
  /** What the service says about it, for the administrator. */
  reason: string;
  /** What went wrong, for the log. */
  problem?: unknown;
};

const sender = { name: "BlueDeck", email: "no-reply@bluedeck.app" };

export async function sendMail(
  { to, subject, html, text }: Mail,
  key: string,
  ask: typeof fetch = fetch,
): Promise<MailResult> {
  try {
    const response = await ask("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": key,
        accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) return { result: "sent", reason: "" };
    const answer: unknown = await response.json().catch(() => null);
    const reason =
      answer && typeof answer === "object" && "message" in answer
        ? String(answer.message).slice(0, 300)
        : "";
    return {
      // Only a wrong address or text stays wrong; everything else can be put
      // right: the key, the daily limit, a failure on their side.
      result: response.status === 400 ? "refused" : "later",
      reason,
      problem: { status: response.status, message: reason },
    };
  } catch (error) {
    return { result: "later", reason: "", problem: error };
  }
}

export type MailLine = { title: string; body: string; link: string };

/** One e-mail about one or several things. */
export function memberMail(
  news: MailLine[],
  language: Language,
): Pick<Mail, "subject" | "html" | "text"> {
  const c = copy[language];
  const lines = news.map((line) => ({
    ...line,
    link: `${line.link}${openedFromNews}`,
  }));
  const [first] = lines;
  const settings = absoluteSiteUrl("/settings/notifications");
  const subject = lines.length === 1 ? first.title : c.several(lines.length);
  return {
    subject,
    text: [
      ...lines.map((line) =>
        [line.title, line.body, absoluteSiteUrl(line.link)]
          .filter(Boolean)
          .join("\n"),
      ),
      `${c.why}\n${settings}`,
    ].join("\n\n"),
    html: page(
      language,
      subject,
      lines.map((line) => block(line, c.open)).join(""),
      `${escapeHtml(c.why)} <a href="${escapeHtml(settings)}" style="color:#086b78">${escapeHtml(c.change)}</a>`,
    ),
  };
}

/** To somebody who is not on BlueDeck yet. */
export function invitationMail(
  invitation: { name: string; yacht: string; position: string; link: string },
  language: Language,
): Pick<Mail, "subject" | "html" | "text"> {
  const c = copy[language];
  const { position, link } = invitation;
  const line = {
    title: c.invited(
      harmlessName(invitation.name) || "BlueDeck",
      harmlessName(invitation.yacht),
    ),
    body: [position && c.position(positionLabel(position, language)), c.about]
      .filter(Boolean)
      .join(" "),
    link,
  };
  return {
    subject: c.invitation,
    text: [line.title, line.body, absoluteSiteUrl(link), c.unexpected].join(
      "\n\n",
    ),
    html: page(
      language,
      c.invitation,
      block(line, c.see),
      escapeHtml(c.unexpected),
    ),
  };
}

/**
 * Whoever invites has written these names, and a stranger reads them. They
 * must not turn into a link, nor into a message of their own.
 */
function harmlessName(name: string) {
  const letters = [
    ...name
      .replace(/:\/\/|[@\u0000-\u001f\u007f]/g, " ")
      // Mail programs make a link of "evil.example", not of "evil. example".
      .replace(/\.(?=[\p{L}\d])/gu, ". ")
      .replace(/\s+/g, " ")
      .trim(),
  ];
  return letters.length > 60
    ? `${letters.slice(0, 59).join("").trim()}…`
    : letters.join("");
}

const copy = {
  en: {
    several: (count: number) => `${count} things are new on BlueDeck`,
    open: "Open",
    see: "See the invitation",
    why: "You get this e-mail because something waits for you on BlueDeck.",
    change: "Change which e-mails you get",
    invitation: "You are invited to join a yacht on BlueDeck",
    invited: (name: string, yacht: string) =>
      `${name} invites you to join ${yacht}`,
    position: (position: string) => `Position: ${position}.`,
    about:
      "BlueDeck is where yacht captains and crew work together. Create an account with this e-mail address to answer.",
    unexpected:
      "If you do not know who invited you, you can ignore this e-mail.",
  },
  tr: {
    several: (count: number) => `BlueDeck'te ${count} yeni bildiriminiz var`,
    open: "Aç",
    see: "Daveti gör",
    why: "Bu e-postayı BlueDeck'te sizi bekleyen bir gelişme olduğu için aldınız.",
    change: "Hangi e-postaları alacağınızı değiştirin",
    invitation: "BlueDeck'te bir yatın mürettebatına davet edildiniz",
    invited: (name: string, yacht: string) =>
      `${name} sizi mürettebatına davet ediyor: ${yacht}`,
    position: (position: string) => `Pozisyon: ${position}.`,
    about:
      "BlueDeck, yat kaptanlarıyla mürettebatın birlikte çalıştığı yerdir. Yanıtlamak için bu e-posta adresiyle hesap açın.",
    unexpected:
      "Sizi davet eden kişiyi tanımıyorsanız bu e-postayı dikkate almayabilirsiniz.",
  },
} as const;

function block({ title, body, link }: MailLine, action: string) {
  return `<tr><td style="padding:0 0 20px">
<p style="margin:0 0 4px;font-size:16px;font-weight:700;color:#071f3c">${escapeHtml(title)}</p>
${body ? `<p style="margin:0 0 10px;font-size:15px;line-height:1.5;color:#10263f">${escapeHtml(body)}</p>` : ""}
<a href="${escapeHtml(absoluteSiteUrl(link))}" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#052440;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none">${escapeHtml(action)}</a>
</td></tr>`;
}

function page(
  language: Language,
  title: string,
  content: string,
  footer: string,
) {
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;background:#f5f8fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f8fb">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e0e8ef;border-radius:16px">
<tr><td style="padding:24px 24px 4px;font-size:20px;font-weight:800;color:#071f3c">BlueDeck</td></tr>
<tr><td style="padding:16px 24px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${content}</table></td></tr>
<tr><td style="padding:16px 24px 24px;border-top:1px solid #e4ebf1;font-size:13px;line-height:1.5;color:#5a6e84">${footer}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
