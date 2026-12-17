import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { isValidEmail, normalizeEmailList } from '@/lib/tools/email';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const [artifact] = await db.select().from(artifacts).where(eq(artifacts.id, id)).limit(1);
  if (!artifact) return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
  if (artifact.userId !== USER_ID) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (artifact.type !== 'outreach') {
    return NextResponse.json({ error: 'Only outreach drafts can be edited.' }, { status: 400 });
  }
  if (artifact.status !== 'draft') {
    return NextResponse.json(
      { error: `Cannot edit an outreach item with status "${artifact.status}".` },
      { status: 409 }
    );
  }

  const payload = (artifact.payload ?? {}) as any;

  const toRaw = typeof body.to === 'string' ? body.to.trim() : payload.to;
  if (!isValidEmail(toRaw)) {
    return NextResponse.json({ error: 'A valid recipient email is required.' }, { status: 400 });
  }

  const ccResult = normalizeEmailList(body.cc !== undefined ? body.cc : payload.cc);
  if (ccResult.invalid.length) {
    return NextResponse.json({ error: `Invalid CC email: ${ccResult.invalid[0]}` }, { status: 400 });
  }

  const subjectRaw = typeof body.subject === 'string' ? body.subject : payload.subject;
  if (typeof subjectRaw !== 'string' || !subjectRaw.trim()) {
    return NextResponse.json({ error: 'Email subject is required.' }, { status: 400 });
  }
  const subject = subjectRaw.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);

  const bodyRaw = typeof body.body === 'string' ? body.body : payload.body;
  if (typeof bodyRaw !== 'string' || !bodyRaw.trim()) {
    return NextResponse.json({ error: 'Email body is required.' }, { status: 400 });
  }
  if (bodyRaw.length > 20_000) {
    return NextResponse.json(
      { error: 'Email body is too long (max 20,000 characters).' },
      { status: 400 }
    );
  }

  const previousHistory = Array.isArray(payload.history) ? payload.history : [];
  const snapshot = {
    savedAt: new Date().toISOString(),
    to: payload.to ?? null,
    cc: payload.cc ?? null,
    subject: payload.subject ?? '',
    body: payload.body ?? '',
  };
  const history = [snapshot, ...previousHistory].slice(0, 10);

  const updatedPayload = {
    ...payload,
    to: toRaw,
    cc: ccResult.valid.length ? ccResult.valid : null,
    subject,
    body: bodyRaw,
    history,
  };

  const [updated] = await db
    .update(artifacts)
    .set({ payload: updatedPayload })
    .where(and(eq(artifacts.id, id), eq(artifacts.userId, USER_ID), eq(artifacts.status, 'draft')))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: 'Draft changed or was sent before saving. Reload and try again.' },
      { status: 409 }
    );
  }

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'update_outreach_draft',
    targetType: 'artifact',
    targetId: id,
    metadata: { to: toRaw, cc: ccResult.valid, historyCount: history.length },
  });

  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [artifact] = await db.select().from(artifacts).where(eq(artifacts.id, id)).limit(1);
  if (!artifact) return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
  if (artifact.userId !== USER_ID) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  if (artifact.type !== 'research' && artifact.type !== 'outreach') {
    return NextResponse.json(
      { error: 'Only research documents and outreach items can be deleted here.' },
      { status: 400 }
    );
  }

  if (artifact.type === 'outreach' && artifact.status === 'sending') {
    return NextResponse.json(
      { error: 'Cannot delete an outreach item while it is being sent.' },
      { status: 409 }
    );
  }

  const payload = (artifact.payload ?? {}) as any;

  await db
    .delete(artifacts)
    .where(
      and(
        eq(artifacts.id, id),
        eq(artifacts.userId, USER_ID),
        eq(artifacts.type, artifact.type)
      )
    );

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: artifact.type === 'research' ? 'delete_research' : 'delete_outreach',
    targetType: 'artifact',
    targetId: id,
    metadata:
      artifact.type === 'research'
        ? { competitor: payload.competitor ?? null, title: payload.title ?? null }
        : { to: payload.to ?? null, subject: payload.subject ?? null, status: artifact.status },
  });

  return new NextResponse(null, { status: 204 });
}