import { NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';

const VARIANT_TYPES = new Set(['condensed_brief', 'recommendation', 'research']);

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [artifact] = await db.select().from(artifacts).where(eq(artifacts.id, id)).limit(1);

  if (!artifact) return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
  if (artifact.userId !== USER_ID) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!VARIANT_TYPES.has(artifact.type)) {
    return NextResponse.json({ error: 'This artifact type does not support variant approval' }, { status: 400 });
  }
  if (artifact.type !== 'research' && !artifact.briefId) {
    return NextResponse.json({ error: 'Brief-scoped artifact is missing briefId' }, { status: 400 });
  }

  const [updated] = await db
    .update(artifacts)
    .set({ status: 'approved' })
    .where(eq(artifacts.id, id))
    .returning();

  const scope =
    artifact.type === 'research'
      ? and(eq(artifacts.userId, USER_ID), eq(artifacts.type, 'research'), ne(artifacts.id, id))
      : and(
          eq(artifacts.userId, USER_ID),
          eq(artifacts.type, artifact.type),
          eq(artifacts.briefId, artifact.briefId!),
          ne(artifacts.id, id)
        );

  const removed = await db.delete(artifacts).where(scope).returning({ id: artifacts.id });

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'accept_variant',
    targetType: 'artifact',
    targetId: id,
    metadata: { type: artifact.type, removedCount: removed.length },
  });

  return NextResponse.json({ artifact: updated, removedCount: removed.length });
}