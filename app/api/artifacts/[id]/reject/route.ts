import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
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
      { error: 'This artifact type does not support variant rejection' },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(artifacts)
    .set({ status: 'rejected' })
    .where(eq(artifacts.id, id))
    .returning();

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'reject_variant',
    targetType: 'artifact',
    targetId: id,
    metadata: { type: artifact.type },
  });

  return NextResponse.json(updated);
}