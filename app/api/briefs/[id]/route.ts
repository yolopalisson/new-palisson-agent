import { NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs, artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { enrichArtifactWithBrandCheck, getBrandVoice } from '@/lib/brand-voice';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const brief = await db.query.briefs.findFirst({
    where: and(eq(briefs.id, id), eq(briefs.userId, USER_ID)),
  });
  if (!brief) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const [arts, brand] = await Promise.all([
    db
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.briefId, id), eq(artifacts.userId, USER_ID))),
    getBrandVoice(USER_ID),
  ]);

  return NextResponse.json({
    brief,
    artifacts: arts.map((a) => enrichArtifactWithBrandCheck(a, brand)),
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const removedArtifacts = await db
    .delete(artifacts)
    .where(
      and(
        eq(artifacts.userId, USER_ID),
        eq(artifacts.briefId, id),
        inArray(artifacts.type, ['condensed_brief', 'recommendation'])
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