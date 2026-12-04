import nodemailer from "nodemailer";
import { ENV } from "./env";

interface SentOtpRecord {
  to: string;
  name: string;
  code: string;
  sentAt: Date;
}

const isTestEnv =
  process.env.VITEST === "true" || process.env.NODE_ENV === "test";

export const testOutbox: SentOtpRecord[] = [];

export function clearTestOutbox(): void {
  testOutbox.length = 0;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildOtpEmailContent(input: {
  name: string;
  code: string;
}) {
  const safeName = escapeHtml(input.name || "Developer");
  const safeCode = escapeHtml(input.code);
  const spacedDigits = safeCode.split("").join(" ");

  const subject = `${input.code} is your APIForge verification code`;
  const html = `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:32px 16px;background:#f5f7fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 20px;background:#0b0d14;color:#ffffff;">
          <div style="font-size:16px;font-weight:600;letter-spacing:-0.01em;">APIForge</div>
          <div style="margin-top:6px;font-size:13px;color:#a3a9b8;">Verify your email address</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">
            Hi ${safeName},
          </p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#374151;">
            Enter the 4-digit verification code below to confirm your APIForge account:
          </p>
          <div style="padding:18px 20px;background:#0b0d14;border-radius:12px;text-align:center;">
            <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.35em;color:#ffffff;">
              ${spacedDigits}
            </span>
          </div>
          <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#6b7487;">
            This code expires in 10 minutes. If you did not request an APIForge account, you can safely ignore this email.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  const text = [
    `Hi ${input.name || "Developer"},`,
    "",
    `Your APIForge verification code is: ${input.code}`,
    "",
    "This code expires in 10 minutes.",
  ].join("\n");

  return { subject, html, text };
}

async function sendViaSmtp(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const transporter = nodemailer.createTransport({
    host: ENV.smtpHost,
    port: ENV.smtpPort,
    secure: ENV.smtpPort === 465,
    auth: {
      user: ENV.smtpUser.trim(),
      pass: ENV.smtpPass.replace(/\s+/g, ""),
    },
  });

  const from = ENV.smtpFrom.trim() || `APIForge <${ENV.smtpUser.trim()}>`;
  await transporter.sendMail({
    from,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
}

async function sendViaResend(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ENV.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: ENV.resendFromEmail,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  if (!response.ok) {
    const raw = await response.text();
    let detail = raw;
    try {
      const parsed = JSON.parse(raw) as { message?: string; error?: string };
      detail = parsed.message || parsed.error || raw;
    } catch {
      // keep raw body
    }
    throw new Error(`Could not deliver verification email: ${detail}`);
  }
}

/** Sends a 4-digit account confirmation OTP email via Gmail SMTP or Resend fallback. */
export async function sendSignupOtpEmail(input: {
  to: string;
  name: string;
  code: string;
}): Promise<void> {
  if (isTestEnv && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      to: input.to,
      name: input.name,
      code: input.code,
      sentAt: new Date(),
    });
    return;
  }

  const content = buildOtpEmailContent({
    name: input.name,
    code: input.code,
  });

  if (ENV.smtpUser.trim() && ENV.smtpPass.trim()) {
    try {
      await sendViaSmtp({
        to: input.to,
        ...content,
      });
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "SMTP delivery failed";
      throw new Error(`Could not deliver verification email via SMTP: ${msg}`);
    }
  }

  if (ENV.resendApiKey.trim()) {
    await sendViaResend({
      to: input.to,
      ...content,
    });
    return;
  }

  throw new Error(
    "Email verification requires SMTP_USER and SMTP_PASS (Gmail App Password) or RESEND_API_KEY in environment variables."
  );
}
