import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { isValidEmail, normalizeEmailList, sendEmail } from '@/lib/tools/email';
import { checkTextAgainstBrandVoice, getBrandVoice } from '@/lib/brand-voice';

export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const [artifact] = await db.select().from(artifacts).where(eq(artifacts.id, id)).limit(1);
  if (!artifact) return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
  if (artifact.userId !== USER_ID) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (artifact.type !== 'outreach' || !artifact.requiresApproval) {
    return NextResponse.json(
      { error: 'Artifact is not an approvable outreach draft' },
      { status: 400 }
    );
  }
  if (artifact.status !== 'draft') {
    return NextResponse.json({ error: `Artifact is already ${artifact.status}` }, { status: 409 });
  }

  const payload = (artifact.payload ?? {}) as any;

  const toRaw =
    typeof body.to === 'string' && body.to.trim() ? body.to.trim() : payload.to;
  if (!isValidEmail(toRaw)) {
    return NextResponse.json({ error: 'A valid recipient email is required.' }, { status: 400 });
  }
  const to = toRaw;

  const ccResult = normalizeEmailList(body.cc !== undefined ? body.cc : payload.cc);
  if (ccResult.invalid.length) {
    return NextResponse.json(
      { error: `Invalid CC email: ${ccResult.invalid[0]}` },
      { status: 400 }
    );
  }

  const subjectRaw =
    typeof body.subject === 'string' && body.subject.trim()
      ? body.subject.trim()
      : payload.subject;
  if (typeof subjectRaw !== 'string' || !subjectRaw.trim()) {
    return NextResponse.json({ error: 'Email subject is required.' }, { status: 400 });
  }
  const subject = subjectRaw.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);

  const bodyRaw =
    typeof body.body === 'string' && body.body.trim() ? body.body : payload.body;
  if (typeof bodyRaw !== 'string' || !bodyRaw.trim()) {
    return NextResponse.json({ error: 'Email body is required.' }, { status: 400 });
  }
  if (bodyRaw.length > 20_000) {
    return NextResponse.json(
      { error: 'Email body is too long (max 20,000 characters).' },
      { status: 400 }
    );
  }

  // Claim the draft atomically so concurrent requests cannot double-send
  const [claimed] = await db
    .update(artifacts)
    .set({ status: 'sending' })
    .where(
      and(
        eq(artifacts.id, id),
        eq(artifacts.userId, USER_ID),
        eq(artifacts.status, 'draft')
      )
    )
    .returning();

  if (!claimed) {
    return NextResponse.json(
      { error: 'This outreach item is already being sent or has been processed.' },
      { status: 409 }
    );
  }

  let result;
  try {
    const brand = await getBrandVoice(USER_ID);
    const brandCheck = checkTextAgainstBrandVoice(`${subject}\n\n${bodyRaw}`, brand);

    // Write intent before the irreversible external action
    await writeAudit({
      userId: USER_ID,
      actor: 'user:palisson',
      action: 'approve_and_send',
      targetType: 'artifact',
      targetId: id,
      metadata: {
        to,
        cc: ccResult.valid,
        subject,
        brandVoiceViolations: brandCheck.bannedPhrasesFound,
      },
    });

    result = await sendEmail({ to, cc: ccResult.valid, subject, body: bodyRaw });
  } catch (e: any) {
    // Revert claim so the draft can be retried
    await db
      .update(artifacts)
      .set({ status: 'draft' })
      .where(and(eq(artifacts.id, id), eq(artifacts.status, 'sending')));

    const message = e?.message ?? 'SMTP send failed';
    await writeAudit({
      userId: USER_ID,
      actor: 'system',
      action: 'outreach_send_failed',
      targetType: 'artifact',
      targetId: id,
      metadata: { to, error: message },
    });

    return NextResponse.json({ error: message }, { status: 500 });
  }

  const updatedPayload = {
    ...payload,
    to,
    cc: ccResult.valid.length ? ccResult.valid : null,
    subject,
    body: result.finalBody,
    sentAt: new Date().toISOString(),
    messageId: result.messageId,
    accepted: result.accepted,
  };

  const [updated] = await db
    .update(artifacts)
    .set({ status: 'sent', payload: updatedPayload })
    .where(eq(artifacts.id, id))
    .returning();

  await writeAudit({
    userId: USER_ID,
    actor: 'system',
    action: 'outreach_sent',
    targetType: 'artifact',
    targetId: id,
    metadata: { to, cc: ccResult.valid, messageId: result.messageId },
  });

  return NextResponse.json(updated);
}