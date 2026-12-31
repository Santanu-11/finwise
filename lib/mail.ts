import { mkdir, writeFile } from "fs/promises";
import path from "path";
import nodemailer from "nodemailer";

export type Mail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

const smtpReady = () => Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM);
/** Without an email service, development saves emails as files instead of sending them. */
const mailFolder = () => process.env.MAIL_DIR || (process.env.NODE_ENV === "production" ? null : ".mail");

export const canSendMail = () => smtpReady() || mailFolder() !== null;

export async function sendMail(mail: Mail) {
  if (smtpReady()) {
    const port = Number(process.env.SMTP_PORT) || 587;
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: 10_000,
      socketTimeout: 20_000,
    });
    await transport.sendMail({ from: process.env.MAIL_FROM, ...mail });
    return;
  }

  const folder = mailFolder();
  if (!folder) throw new Error("Email isn't set up: SMTP_HOST and MAIL_FROM are missing");
  const dir = path.resolve(/* turbopackIgnore: true */ process.cwd(), folder);
  await mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${mail.subject.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}`;
  await writeFile(path.join(dir, `${name}.html`), mail.html);
  await writeFile(path.join(dir, `${name}.json`), JSON.stringify(mail, null, 2));
  console.log(`📧 Not sent (no SMTP_HOST). Email to ${mail.to} saved in ${folder}/${name}.html\n${mail.text}\n`);
}

export const siteUrl = (route: string) =>
  new URL(route, process.env.NEXTAUTH_URL || "http://localhost:3000").toString();

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** `body` must already be safe HTML. */
export function mailLayout(title: string, body: string, footer = "") {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#334155;font-size:15px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px">
<p style="margin:0 0 20px;font-size:18px;font-weight:bold;color:#0f172a">FinWise</p>
<h1 style="margin:0 0 12px;font-size:20px;color:#0f172a">${escapeHtml(title)}</h1>
${body}
</div>
<div style="max-width:560px;margin:12px auto 0;color:#64748b;font-size:12px;text-align:center">${footer}</div>
</body>
</html>`;
}

export const mailButton = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${escapeHtml(label)}</a></p>`;
