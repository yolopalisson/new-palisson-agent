import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs, artifacts } from '@/lib/db/schema';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const brief = await db.query.briefs.findFirst({ where: eq(briefs.id, id) });
  if (!brief) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const arts = await db.select().from(artifacts).where(eq(artifacts.briefId, id));
  return NextResponse.json({ brief, artifacts: arts });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.delete(briefs).where(eq(briefs.id, id));
  return new NextResponse(null, { status: 204 });
}