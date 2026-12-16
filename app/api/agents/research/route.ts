import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { runCompetitorResearch } from '@/lib/agents/research';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!body.competitor || typeof body.competitor !== 'string' || body.competitor.trim().length < 2) {
    return NextResponse.json(
      { error: 'Provide a competitor name (at least 2 characters).' },
      { status: 400 }
    );
  }

  try {
    const artifact = await runCompetitorResearch({
      competitor: body.competitor,
      focus: typeof body.focus === 'string' ? body.focus.trim() : undefined,
      briefId: typeof body.briefId === 'string' && body.briefId ? body.briefId : null,
      userId: USER_ID,
    });
    return NextResponse.json(artifact, { status: 201 });
  } catch (e: any) {
    console.error('Research error:', e);
    const message = e?.message || e?.cause?.message || 'Research failed';
    return NextResponse.json(
      {
        error: message,
        detail: process.env.NODE_ENV === 'development' ? String(e?.stack ?? e) : undefined,
      },
      { status: 500 }
    );
  }
}