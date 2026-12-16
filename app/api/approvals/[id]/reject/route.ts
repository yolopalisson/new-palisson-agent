import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [updated] = await db
    .update(artifacts)
    .set({ status: 'rejected' })
    .where(eq(artifacts.id, id))
    .returning();

  if (!updated) return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'reject_artifact',
    targetType: 'artifact',
    targetId: id,
  });

  return NextResponse.json(updated);
}