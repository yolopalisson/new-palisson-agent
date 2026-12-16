import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { sendApprovedEmail } from '@/lib/tools/email';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const [artifact] = await db.select().from(artifacts).where(eq(artifacts.id, id)).limit(1);
  if (!artifact) return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
  if (!artifact.requiresApproval) {
    return NextResponse.json({ error: 'This artifact does not require approval' }, { status: 400 });
  }
  if (artifact.status !== 'draft') {
    return NextResponse.json({ error: `Artifact is already ${artifact.status}` }, { status: 409 });
  }

  const payload = (artifact.payload ?? {}) as any;
  const to = typeof body.to === 'string' && body.to.trim() ? body.to.trim() : payload.to;
  const subject = payload.subject;
  const text = payload.body;

  if (!to || !EMAIL_RE.test(to) || !subject || !text) {
    return NextResponse.json({ error: 'Missing valid recipient, subject, or body.' }, { status: 400 });
  }

  // Write intent before the irreversible external action
  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'approve_and_send',
    targetType: 'artifact',
    targetId: id,
    metadata: { to, subject },
  });

  try {
    await sendApprovedEmail(to, subject, text);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'SMTP send failed' }, { status: 500 });
  }

  const [updated] = await db
    .update(artifacts)
    .set({
      status: 'sent',
      payload: { ...payload, to },
    })
    .where(eq(artifacts.id, id))
    .returning();

  await writeAudit({
    userId: USER_ID,
    actor: 'system',
    action: 'outreach_sent',
    targetType: 'artifact',
    targetId: id,
    metadata: { to },
  });

  return NextResponse.json(updated);
}