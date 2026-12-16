import { NextResponse } from 'next/server';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const rows = await db
    .select()
    .from(artifacts)
    .where(and(eq(artifacts.userId, USER_ID), eq(artifacts.requiresApproval, true)))
    .orderBy(
      sql`case when ${artifacts.status} = 'draft' then 0 else 1 end`,
      desc(artifacts.createdAt)
    )
    .limit(100);
  return NextResponse.json(rows);
}