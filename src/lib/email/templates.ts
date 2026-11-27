import { formatIstDateTime } from "@/lib/format/date";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMessageHtml(message: string): string {
  return message
    .split(/\r?\n\r?\n/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map(
      (para) =>
        `<p style="margin:0 0 14px;color:#1e293b;font-size:15px;line-height:1.6;">${escapeHtml(
          para
        ).replace(/\r?\n/g, "<br />")}</p>`
    )
    .join("");
}

export interface RenderedEmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export function buildInvitationEmailTemplate(input: {
  recipientName?: string | null;
  roleLabel: string;
  clubName?: string | null;
  acceptUrl: string;
  expiresAtIso: string;
}): RenderedEmailTemplate {
  const greetingName = input.recipientName?.trim() || "there";
  const expiresIst = formatIstDateTime(input.expiresAtIso);
  const clubContext = input.clubName?.trim()
    ? `${input.clubName.trim()} (Magnificate Christmas 2026)`
    : "Magnificate — Christmas 2026";
  const subject = `You're invited to join ${clubContext}`;

  const safeGreeting = escapeHtml(greetingName);
  const safeRole = escapeHtml(input.roleLabel);
  const safeClub = escapeHtml(clubContext);
  const safeUrl = escapeHtml(input.acceptUrl);
  const safeExpires = escapeHtml(expiresIst);

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
            <tr>
              <td style="background-color:#0f172a;padding:24px 28px;color:#ffffff;">
                <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#cbd5e1;">Magnificate · December 1–12, 2026</p>
                <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;color:#ffffff;">Account Invitation</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 14px;color:#0f172a;font-size:16px;font-weight:600;">Hello ${safeGreeting},</p>
                <p style="margin:0 0 14px;color:#1e293b;font-size:15px;line-height:1.6;">
                  You have been invited to join <strong>${safeClub}</strong> as a <strong>${safeRole}</strong>.
                </p>
                <p style="margin:0 0 18px;color:#1e293b;font-size:15px;line-height:1.6;">
                  Use the button below to verify your details and choose your own password. For your security, this invitation link is single-use and expires on <strong>${safeExpires}</strong>.
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0;">
                  <tr>
                    <td style="border-radius:6px;background-color:#0f172a;">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">Complete Account Setup</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px;color:#475569;font-size:13px;line-height:1.5;">
                  If the button does not work, copy and paste this link into your browser:
                </p>
                <p style="margin:0 0 16px;word-break:break-all;color:#0f172a;font-size:12px;font-family:monospace;">${safeUrl}</p>
                <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5;">
                  If you did not expect this invitation, you can safely ignore this email.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Magnificate — Christmas 2026 (December 1-12, 2026)`,
    ``,
    `Hello ${greetingName},`,
    ``,
    `You have been invited to join ${clubContext} as a ${input.roleLabel}.`,
    ``,
    `Complete your account setup and set your password using this single-use link:`,
    input.acceptUrl,
    ``,
    `This invitation expires on ${expiresIst}.`,
    `If you did not expect this invitation, you can safely ignore this message.`,
  ].join("\n");

  return { subject, html, text };
}

export function buildEventUpdateEmailTemplate(input: {
  eventTitle: string;
  subject: string;
  message: string;
  startsAtIso: string;
  endsAtIso?: string | null;
  venue?: string | null;
  eventUrl?: string | null;
  recipientName?: string | null;
}): RenderedEmailTemplate {
  const greetingName = input.recipientName?.trim() || "Member";
  const startsIst = formatIstDateTime(input.startsAtIso);
  const endsIst = input.endsAtIso ? formatIstDateTime(input.endsAtIso) : null;
  const dateDisplay = endsIst ? `${startsIst} – ${endsIst}` : startsIst;
  const venueDisplay = input.venue?.trim() || "To be announced";

  const safeSubject = escapeHtml(input.subject);
  const safeTitle = escapeHtml(input.eventTitle);
  const safeGreeting = escapeHtml(greetingName);
  const safeDate = escapeHtml(dateDisplay);
  const safeVenue = escapeHtml(venueDisplay);
  const bodyHtml = formatMessageHtml(input.message);
  const safeEventUrl = input.eventUrl ? escapeHtml(input.eventUrl) : null;

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${safeSubject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
            <tr>
              <td style="background-color:#0f172a;padding:24px 28px;color:#ffffff;">
                <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#cbd5e1;">Magnificate 2026 · Event Update</p>
                <h1 style="margin:8px 0 0;font-size:21px;line-height:1.3;color:#ffffff;">${safeTitle}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 14px;color:#0f172a;font-size:15px;font-weight:600;">Hello ${safeGreeting},</p>
                ${bodyHtml}
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                  <tr>
                    <td style="padding:14px 16px;font-size:14px;color:#1e293b;line-height:1.5;">
                      <p style="margin:0 0 6px;"><strong>When:</strong> ${safeDate}</p>
                      <p style="margin:0;"><strong>Venue:</strong> ${safeVenue}</p>
                    </td>
                  </tr>
                </table>
                ${
                  safeEventUrl
                    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:18px 0 0;">
                  <tr>
                    <td style="border-radius:6px;background-color:#0f172a;">
                      <a href="${safeEventUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 20px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">View Event Details</a>
                    </td>
                  </tr>
                </table>`
                    : ""
                }
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textLines = [
    `Magnificate 2026 — Event Update: ${input.eventTitle}`,
    ``,
    `Hello ${greetingName},`,
    ``,
    input.message.trim(),
    ``,
    `When: ${dateDisplay}`,
    `Venue: ${venueDisplay}`,
  ];
  if (input.eventUrl) {
    textLines.push(``, `Event link: ${input.eventUrl}`);
  }

  return {
    subject: input.subject.trim(),
    html,
    text: textLines.join("\n"),
  };
}
