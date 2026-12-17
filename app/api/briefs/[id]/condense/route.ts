import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { condenseBrief } from '@/lib/agents/brief';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const artifact = await condenseBrief(id, USER_ID);
    return NextResponse.json(artifact, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Failed to condense' }, { status: 500 });
  }
}