import { NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs, artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { BriefPayloadSchema } from '@/lib/agents/brief';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const brief = await db.query.briefs.findFirst({
    where: and(eq(briefs.id, id), eq(briefs.userId, USER_ID)),
  });
  if (!brief) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const arts = await db
    .select()
    .from(artifacts)
    .where(and(eq(artifacts.briefId, id), eq(artifacts.userId, USER_ID)));

  return NextResponse.json({ brief, artifacts: arts });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const [brief] = await db
    .select()
    .from(briefs)
    .where(and(eq(briefs.id, id), eq(briefs.userId, USER_ID)))
    .limit(1);

  if (!brief) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const existing = (brief.payload ?? {}) as Record<string, any>;

  const toArray = (
    value: unknown,
    splitter: RegExp,
    stripBullet = false
  ): string[] | undefined => {
    if (value === undefined) return undefined;
    if (Array.isArray(value)) {
      return value
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim())
        .filter(Boolean);
    }
    if (typeof value === 'string') {
      return value
        .split(splitter)
        .map((s) => (stripBullet ? s.replace(/^[-*•]\s*/, '') : s).trim())
        .filter(Boolean);
    }
    return undefined;
  };

  const asOptionalText = (value: unknown): string | null | undefined => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value === 'string') return value.trim() || null;
    return undefined;
  };

  const asText = (value: unknown, fallback: string): string => {
    if (typeof value === 'string' && value.trim()) return value.trim();
    return fallback;
  };

  const existingArray = (key: string): string[] => {
    const v = existing[key];
    if (!Array.isArray(v)) return [];
    return v.filter((item): item is string => typeof item === 'string');
  };

  const offerInput = asOptionalText(body.offer);
  const deadlineInput = asOptionalText(body.deadline);
  const notesInput = asOptionalText(body.notes);

  const candidate = {
    title: asText(body.title, existing.title ?? brief.title),
    summary: asText(body.summary, existing.summary ?? existing.objective ?? ''),
    objective: asText(body.objective, existing.objective ?? ''),
    audience: asText(body.audience, existing.audience ?? ''),
    audiencePainPoints:
      toArray(body.audiencePainPoints, /\r?\n/, true) ??
      existingArray('audiencePainPoints'),
    offer: offerInput !== undefined ? offerInput : existing.offer ?? null,
    coreMessage: asText(body.coreMessage, existing.coreMessage ?? existing.objective ?? ''),
    keyMessages: toArray(body.keyMessages, /\r?\n/, true) ?? existingArray('keyMessages'),
    differentiators:
      toArray(body.differentiators, /\r?\n/, true) ?? existingArray('differentiators'),
    callToAction: asText(body.callToAction, existing.callToAction ?? ''),
    channels: toArray(body.channels, /[,;\n]+/) ?? existingArray('channels'),
    kpi: asText(body.kpi, existing.kpi ?? ''),
    successMetrics:
      toArray(body.successMetrics, /\r?\n/, true) ?? existingArray('successMetrics'),
    constraints: toArray(body.constraints, /\r?\n/, true) ?? existingArray('constraints'),
    risks: toArray(body.risks, /\r?\n/, true) ?? existingArray('risks'),
    deadline: deadlineInput !== undefined ? deadlineInput : existing.deadline ?? null,
    firstSteps: toArray(body.firstSteps, /\r?\n/, true) ?? existingArray('firstSteps'),
    assumptions: toArray(body.assumptions, /\r?\n/, true) ?? existingArray('assumptions'),
    openQuestions:
      toArray(body.openQuestions, /\r?\n/, true) ?? existingArray('openQuestions'),
    notes: notesInput !== undefined ? notesInput : existing.notes ?? null,
  };

  const parsed = BriefPayloadSchema.safeParse(candidate);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: first
          ? `${first.path.join('.') || 'payload'}: ${first.message}`
          : 'Invalid brief payload.',
      },
      { status: 400 }
    );
  }

  const payload = parsed.data;

  const [updated] = await db
    .update(briefs)
    .set({
      title: payload.title,
      payload,
      version: (brief.version ?? 1) + 1,
      updatedAt: new Date(),
    })
    .where(and(eq(briefs.id, id), eq(briefs.userId, USER_ID)))
    .returning();

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'update_brief',
    targetType: 'brief',
    targetId: id,
    metadata: { version: updated?.version ?? (brief.version ?? 1) + 1 },
  });

  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const removedArtifacts = await db
    .delete(artifacts)
    .where(
      and(
        eq(artifacts.userId, USER_ID),
        eq(artifacts.briefId, id),
        inArray(artifacts.type, ['condensed_brief', 'recommendation', 'content_pack'])
      )
    )
    .returning({ id: artifacts.id });

  const [deleted] = await db
    .delete(briefs)
    .where(and(eq(briefs.id, id), eq(briefs.userId, USER_ID)))
    .returning({ id: briefs.id });

  if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'delete_brief',
    targetType: 'brief',
    targetId: id,
    metadata: { removedArtifacts: removedArtifacts.length },
  });

  return new NextResponse(null, { status: 204 });
}