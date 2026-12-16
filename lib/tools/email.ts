import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(input: unknown): input is string {
  if (typeof input !== 'string') return false;
  const value = input.trim();
  if (!value || value.length > 254) return false;
  if (/[\r\n]/.test(value)) return false;
  return EMAIL_RE.test(value);
}

export function normalizeEmailList(input: unknown): { valid: string[]; invalid: string[] } {
  const raw: string[] = [];
  if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === 'string') raw.push(...item.split(/[,;\n]+/));
      else if (item != null) raw.push(String(item));
    }
  } else if (typeof input === 'string') {
    raw.push(...input.split(/[,;\n]+/));
  }

  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const part of raw) {
    const value = part.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (isValidEmail(value)) valid.push(value);
    else invalid.push(value);
  }

  return { valid, invalid };
}

export function getMissingEmailConfig(): string[] {
  const required = ['TITAN_SMTP_HOST', 'TITAN_SMTP_USER', 'TITAN_SMTP_PASS', 'TITAN_FROM_ADDRESS'];
  return required.filter((key) => !process.env[key]);
}

export function getEmailSignature(): string {
  const custom = process.env.EMAIL_SIGNATURE?.trim();
  if (custom) return custom;

  const lines = ['—', 'Palisson Tech & Media'];
  const website = process.env.PALISSON_WEBSITE?.trim();
  if (website) lines.push(website);
  lines.push('Independent web studio · South Africa');
  return lines.join('\n');
}

export function appendSignatureIfMissing(body: string): string {
  const trimmed = body.trimEnd();
  const signature = getEmailSignature();
  if (trimmed.endsWith(signature)) return trimmed;
  return `${trimmed}\n\n${signature}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function plainTextToHtml(text: string): string {
  const escaped = escapeHtml(text);
  const linked = escaped.replace(
    /(https?:\/\/[^\s<]+)/g,
    (url) => `<a href="${url}" style="color:#115e52;text-decoration:underline;">${url}</a>`
  );

  const paragraphs = linked
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px 0;">${p.replace(/\n/g, '<br />')}</p>`)
    .join('');

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f6f4ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#12191f;font-size:15px;line-height:1.6;">
    <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
      <div style="background:#ffffff;border:1px solid #d8d2c7;border-radius:16px;padding:24px;">
        ${paragraphs}
      </div>
    </div>
  </body>
</html>`;
}

function createTransporter(): Transporter {
  const missing = getMissingEmailConfig();
  if (missing.length) {
    throw new Error(`Titan SMTP is not configured. Missing: ${missing.join(', ')}`);
  }

  const host = process.env.TITAN_SMTP_HOST!;
  const port = Number(process.env.TITAN_SMTP_PORT ?? 465);
  const user = process.env.TITAN_SMTP_USER!;
  const pass = process.env.TITAN_SMTP_PASS!;

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

export async function verifySmtpConnection(): Promise<void> {
  const transporter = createTransporter();
  await transporter.verify();
}

export type SendEmailResult = {
  messageId: string;
  accepted: string[];
  rejected: string[];
  response: string;
  finalBody: string;
  to: string;
  cc: string[];
};

export async function sendEmail(opts: {
  to: string;
  cc?: string[];
  subject: string;
  body: string;
}): Promise<SendEmailResult> {
  const to = opts.to?.trim();
  if (!isValidEmail(to)) throw new Error('A valid recipient email is required.');

  const ccResult = normalizeEmailList(opts.cc ?? []);
  if (ccResult.invalid.length) throw new Error(`Invalid CC email: ${ccResult.invalid[0]}`);

  const subject = (opts.subject ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  if (!subject) throw new Error('Email subject is required.');

  const rawBody = opts.body ?? '';
  if (!rawBody.trim()) throw new Error('Email body is required.');
  if (rawBody.length > 20_000) throw new Error('Email body is too long (max 20,000 characters).');

  const finalBody = appendSignatureIfMissing(rawBody);
  const fromAddress = process.env.TITAN_FROM_ADDRESS!;
  const fromName = process.env.TITAN_FROM_NAME?.trim() || 'Palisson Tech & Media';

  const transporter = createTransporter();
  const info = await transporter.sendMail({
    from: { name: fromName, address: fromAddress },
    replyTo: fromAddress,
    to,
    cc: ccResult.valid.length ? ccResult.valid.join(', ') : undefined,
    subject,
    text: finalBody,
    html: plainTextToHtml(finalBody),
  });

  return {
    messageId: info.messageId,
    accepted: (info.accepted ?? []).map(String),
    rejected: (info.rejected ?? []).map(String),
    response: info.response ?? '',
    finalBody,
    to,
    cc: ccResult.valid,
  };
}