import { NextResponse } from 'next/server';
import { desc, eq, and } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';

export async function GET() {
  const rows = await db
    .select()
    .from(artifacts)
    .where(and(eq(artifacts.userId, USER_ID), eq(artifacts.requiresApproval, true)))
    .orderBy(desc(artifacts.createdAt));
  return NextResponse.json(rows);
}