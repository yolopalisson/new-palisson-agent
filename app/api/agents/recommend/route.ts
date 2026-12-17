import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { recommendActions } from '@/lib/agents/recommend';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!body.briefId) {
    return NextResponse.json({ error: 'briefId is required' }, { status: 400 });
  }
  try {
    const artifact = await recommendActions(body.briefId, USER_ID);
    return NextResponse.json(artifact, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Failed to recommend' }, { status: 500 });
  }
}