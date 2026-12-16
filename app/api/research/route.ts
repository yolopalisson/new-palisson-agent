import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const rows = await db
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.userId, USER_ID), eq(artifacts.type, 'research')))
      .orderBy(desc(artifacts.createdAt))
      .limit(50);
    return NextResponse.json(rows);
  } catch (e: any) {
    console.error('GET /api/research failed:', e);
    return NextResponse.json({ error: e?.message ?? 'Failed to load research' }, { status: 500 });
  }
}