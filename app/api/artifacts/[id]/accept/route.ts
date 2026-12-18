import { NextResponse } from 'next/server';
import { and, eq, ne, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';

const VARIANT_TYPES = new Set(['condensed_brief', 'recommendation', 'research', 'content_pack']);

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [artifact] = await db.select().from(artifacts).where(eq(artifacts.id, id)).limit(1);

  if (!artifact) return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
  if (artifact.userId !== USER_ID) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!VARIANT_TYPES.has(artifact.type)) {
    return NextResponse.json(
      { error: 'This artifact type does not support variant approval' },
      { status: 400 }
    );
  }
  if (artifact.type !== 'research' && !artifact.briefId) {
    return NextResponse.json({ error: 'Brief-scoped artifact is missing briefId' }, { status: 400 });
  }

  const payload = (artifact.payload ?? {}) as any;

  const [updated] = await db
    .update(artifacts)
    .set({ status: 'approved' })
    .where(eq(artifacts.id, id))
    .returning();

  let removed: { id: string }[] = [];

  if (artifact.type === 'research') {
    const competitor = String(payload.competitor ?? '').trim().toLowerCase();
    const title = String(payload.title ?? '').trim().toLowerCase();
    const groupKey = competitor || title;

    if (groupKey) {
      const competitorKey = sql<string>`lower(trim(coalesce(${artifacts.payload}->>'competitor', '')))`;
      const titleKey = sql<string>`lower(trim(coalesce(${artifacts.payload}->>'title', '')))`;
      const matchGroup = competitor
        ? sql`${competitorKey} = ${competitor}`
        : sql`${titleKey} = ${title}`;

      removed = await db
        .delete(artifacts)
        .where(
          and(
            eq(artifacts.userId, USER_ID),
            eq(artifacts.type, 'research'),
            matchGroup,
            ne(artifacts.id, id)
          )
        )
        .returning({ id: artifacts.id });
    }
  } else {
    removed = await db
      .delete(artifacts)
      .where(
        and(
          eq(artifacts.userId, USER_ID),
          eq(artifacts.type, artifact.type),
          eq(artifacts.briefId, artifact.briefId!),
          ne(artifacts.id, id)
        )
      )
      .returning({ id: artifacts.id });
  }

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'accept_variant',
    targetType: 'artifact',
    targetId: id,
    metadata: {
      type: artifact.type,
      removedCount: removed.length,
      group:
        artifact.type === 'research'
          ? String(payload.competitor ?? payload.title ?? '').trim()
          : artifact.briefId,
    },
  });

  return NextResponse.json({ artifact: updated, removedCount: removed.length });
}