import nodemailer from 'nodemailer';

export async function sendApprovedEmail(to: string, subject: string, body: string) {
  const host = process.env.TITAN_SMTP_HOST;
  const user = process.env.TITAN_SMTP_USER;
  const pass = process.env.TITAN_SMTP_PASS;
  const from = process.env.TITAN_FROM_ADDRESS;

  if (!host || !user || !pass || !from) {
    throw new Error(
      'Titan SMTP is not configured. Add TITAN_SMTP_HOST, TITAN_SMTP_USER, TITAN_SMTP_PASS, and TITAN_FROM_ADDRESS to .env.local.'
    );
  }

  const port = Number(process.env.TITAN_SMTP_PORT ?? 465);
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to,
    subject,
    text: body,
  });
}