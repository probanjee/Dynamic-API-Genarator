import nodemailer from "nodemailer";
import { ENV } from "./env";

interface SentEmailRecord {
  kind: "otp" | "welcome" | "delete_otp" | "deleted";
  to: string;
  name: string;
  code?: string;
  sentAt: Date;
}

const isTestEnv =
  process.env.VITEST === "true" || process.env.NODE_ENV === "test";

export const testOutbox: SentEmailRecord[] = [];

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

function wrapEmailHtml(input: { subtitle: string; bodyHtml: string }): string {
  return `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:32px 16px;background:#f5f7fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;background:#0b0d14;color:#ffffff;border-bottom:3px solid #dc2626;">
          <div style="font-size:16px;font-weight:600;letter-spacing:-0.01em;">
            API<span style="color:#ef4444;">Forge</span>
          </div>
          <div style="margin-top:4px;font-size:13px;color:#9ca3af;">${escapeHtml(input.subtitle)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          ${input.bodyHtml}
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();
}

function buildOtpEmailContent(input: {
  purpose: "signup" | "delete";
  name: string;
  code: string;
}) {
  const safeName = escapeHtml(input.name || "Developer");
  const safeCode = escapeHtml(input.code);
  const spacedDigits = safeCode.split("").join(" ");
  const isDelete = input.purpose === "delete";

  const subject = isDelete
    ? `${input.code} is your APIForge account deletion code`
    : `${input.code} is your APIForge verification code`;
  const subtitle = isDelete
    ? "Confirm account deletion"
    : "Verify your email address";
  const promptText = isDelete
    ? "Enter the 4-digit security code below to permanently delete your APIForge account and all saved projects:"
    : "Enter the 4-digit verification code below to confirm your APIForge account:";
  const ignoreNote = isDelete
    ? "This code expires in 10 minutes. If you did not request account deletion, change your password right away."
    : "This code expires in 10 minutes. If you did not request an APIForge account, you can safely ignore this email.";

  const html = wrapEmailHtml({
    subtitle,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">
        Hi ${safeName},
      </p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#374151;">
        ${promptText}
      </p>
      <div style="padding:18px 20px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;text-align:center;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.35em;color:#111827;">
          ${spacedDigits}
        </span>
      </div>
      <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#6b7280;">
        ${ignoreNote}
      </p>`,
  });

  const text = [
    `Hi ${input.name || "Developer"},`,
    "",
    isDelete
      ? `Your APIForge account deletion verification code is: ${input.code}`
      : `Your APIForge verification code is: ${input.code}`,
    "",
    "This code expires in 10 minutes.",
  ].join("\n");

  return { subject, html, text };
}

function buildStatusEmailContent(input: {
  kind: "welcome" | "deleted";
  name: string;
  email: string;
}) {
  const safeName = escapeHtml(input.name || "Developer");
  const safeEmail = escapeHtml(input.email);
  const isDeleted = input.kind === "deleted";

  const subject = isDeleted
    ? "Your APIForge account has been deleted"
    : "Welcome to APIForge — your account has been created";
  const subtitle = isDeleted
    ? "Account deletion confirmed"
    : "Account confirmation";
  const badgeStyle = isDeleted
    ? "background:#fee2e2;color:#b91c1c;"
    : "background:#dcfce7;color:#15803d;";
  const badgeText = isDeleted ? "Account permanently deleted" : "Verified &amp; active";
  const headline = isDeleted
    ? `Your APIForge account (<strong style="color:#111827;">${safeEmail}</strong>) has been permanently deleted.`
    : `Your APIForge account (<strong style="color:#111827;">${safeEmail}</strong>) has been verified and created successfully.`;
  const detailBox = isDeleted
    ? "All saved API projects, endpoints, JSON schemas, middleware policies, security scans, generated files, and audit logs linked to this account have been removed."
    : "You can now model REST endpoints and JSON schemas, run security scans, test mock routes, and export OpenAPI 3.0, FastAPI, or Express backends.";
  const footer = isDeleted
    ? "Keep this email for your records. You can create a new account anytime if you return."
    : "Keep this email as confirmation of your registration. If you didn&apos;t create this account, please contact support right away.";

  const html = wrapEmailHtml({
    subtitle,
    bodyHtml: `
      <div style="display:inline-block;padding:4px 10px;margin-bottom:16px;border-radius:999px;${badgeStyle}font-size:12px;font-weight:600;">
        ${badgeText}
      </div>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#374151;">
        Hi ${safeName},
      </p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151;">
        ${headline}
      </p>
      <div style="padding:14px 16px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:10px;font-size:13px;line-height:1.6;color:#4b5563;">
        ${detailBox}
      </div>
      <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#6b7280;">
        ${footer}
      </p>`,
  });

  const text = [
    `Hi ${input.name || "Developer"},`,
    "",
    isDeleted
      ? `Your APIForge account (${input.email}) and all associated project data have been permanently deleted.`
      : `Your APIForge account (${input.email}) has been verified and created successfully.`,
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

async function deliverEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  if (ENV.smtpUser.trim() && ENV.smtpPass.trim()) {
    try {
      await sendViaSmtp(input);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "SMTP delivery failed";
      throw new Error(`Could not deliver email via SMTP: ${msg}`);
    }
  }

  if (ENV.resendApiKey.trim()) {
    await sendViaResend(input);
    return;
  }

  throw new Error(
    "Email delivery requires SMTP_USER and SMTP_PASS (Gmail App Password) or RESEND_API_KEY in environment variables."
  );
}

/** Sends a 4-digit signup verification OTP email via Gmail SMTP or Resend fallback. */
export async function sendSignupOtpEmail(input: {
  to: string;
  name: string;
  code: string;
}): Promise<void> {
  if (isTestEnv && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      kind: "otp",
      to: input.to,
      name: input.name,
      code: input.code,
      sentAt: new Date(),
    });
    return;
  }

  const content = buildOtpEmailContent({
    purpose: "signup",
    name: input.name,
    code: input.code,
  });
  await deliverEmail({ to: input.to, ...content });
}

/** Sends a 4-digit account deletion verification OTP email. */
export async function sendDeleteAccountOtpEmail(input: {
  to: string;
  name: string;
  code: string;
}): Promise<void> {
  if (isTestEnv && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      kind: "delete_otp",
      to: input.to,
      name: input.name,
      code: input.code,
      sentAt: new Date(),
    });
    return;
  }

  const content = buildOtpEmailContent({
    purpose: "delete",
    name: input.name,
    code: input.code,
  });
  await deliverEmail({ to: input.to, ...content });
}

/** Sends an account-created confirmation email once OTP verification succeeds. */
export async function sendAccountCreatedEmail(input: {
  to: string;
  name: string;
}): Promise<void> {
  if (isTestEnv && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      kind: "welcome",
      to: input.to,
      name: input.name,
      sentAt: new Date(),
    });
    return;
  }

  const content = buildStatusEmailContent({
    kind: "welcome",
    name: input.name,
    email: input.to,
  });
  await deliverEmail({ to: input.to, ...content });
}

/** Sends an account-deleted confirmation email once deletion succeeds. */
export async function sendAccountDeletedEmail(input: {
  to: string;
  name: string;
}): Promise<void> {
  if (isTestEnv && process.env.USE_LIVE_RESEND_IN_TESTS !== "true") {
    testOutbox.push({
      kind: "deleted",
      to: input.to,
      name: input.name,
      sentAt: new Date(),
    });
    return;
  }

  const content = buildStatusEmailContent({
    kind: "deleted",
    name: input.name,
    email: input.to,
  });
  await deliverEmail({ to: input.to, ...content });
}
