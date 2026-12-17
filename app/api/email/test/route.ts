import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import {
  getMissingEmailConfig,
  isValidEmail,
  sendEmail,
  verifySmtpConnection,
} from '@/lib/tools/email';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const to = typeof body.to === 'string' ? body.to.trim() : '';

  if (!isValidEmail(to)) {
    return NextResponse.json({ error: 'Provide a valid recipient email.' }, { status: 400 });
  }

  const missing = getMissingEmailConfig();
  if (missing.length) {
    return NextResponse.json(
      { error: `Titan SMTP is not configured. Missing: ${missing.join(', ')}` },
      { status: 400 }
    );
  }

  try {
    await verifySmtpConnection();

    const subject = 'Palisson Agent — SMTP delivery test';
    const text = [
      'This is a test email from Palisson Agent.',
      '',
      `Sent at: ${new Date().toISOString()}`,
      '',
      'If you received this, Titan SMTP is working.',
    ].join('\n');

    const result = await sendEmail({ to, subject, body: text });

    await writeAudit({
      userId: USER_ID,
      actor: 'user:palisson',
      action: 'email_test_sent',
      targetType: 'email',
      targetId: to,
      metadata: { messageId: result.messageId, accepted: result.accepted },
    });

    return NextResponse.json({
      ok: true,
      messageId: result.messageId,
      accepted: result.accepted,
    });
  } catch (e: any) {
    await writeAudit({
      userId: USER_ID,
      actor: 'system',
      action: 'email_test_failed',
      targetType: 'email',
      targetId: to,
      metadata: { error: e?.message ?? 'Test email failed' },
    });
    return NextResponse.json({ error: e?.message ?? 'Test email failed' }, { status: 500 });
  }
}