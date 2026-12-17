import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { createBriefFromPrompt } from '@/lib/agents/brief';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  const rows = await db
    .select()
    .from(briefs)
    .where(eq(briefs.userId, USER_ID))
    .orderBy(desc(briefs.updatedAt));
  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!body.prompt || typeof body.prompt !== 'string' || body.prompt.trim().length < 5) {
    return NextResponse.json({ error: 'Provide a prompt of at least 5 characters.' }, { status: 400 });
  }
  try {
    const row = await createBriefFromPrompt(body.prompt.trim(), USER_ID);
    return NextResponse.json(row, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Agent failed' }, { status: 500 });
  }
}