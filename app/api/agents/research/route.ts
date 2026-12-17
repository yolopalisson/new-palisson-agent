import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { runCompetitorResearch } from '@/lib/agents/research';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type ErrorWithCause = Error & {
  cause?: {
    message?: string;
    code?: string;
    detail?: string;
    hint?: string;
  };
};

function describeError(e: unknown) {
  const err = e as ErrorWithCause;
  const cause = err?.cause;

  return {
    message: cause?.message ?? err?.message ?? 'Research failed',
    code: cause?.code,
    detail: cause?.detail,
    hint: cause?.hint,
    stack:
      process.env.NODE_ENV === 'development'
        ? (err?.stack ?? String(e))
        : undefined,
  };
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  if (
    !body.competitor ||
    typeof body.competitor !== 'string' ||
    body.competitor.trim().length < 2
  ) {
    return NextResponse.json(
      { error: 'Provide a competitor name (at least 2 characters).' },
      { status: 400 }
    );
  }

  try {
    const artifact = await runCompetitorResearch({
      competitor: body.competitor,
      focus: typeof body.focus === 'string' ? body.focus.trim() : undefined,
      briefId:
        typeof body.briefId === 'string' && body.briefId ? body.briefId : null,
      userId: USER_ID,
    });

    return NextResponse.json(artifact, { status: 201 });
  } catch (e: unknown) {
    const info = describeError(e);
    console.error('POST /api/agents/research failed:', info);

    return NextResponse.json(
      {
        error: info.message,
        code: info.code,
        detail: info.detail,
        hint: info.hint,
        ...(process.env.NODE_ENV === 'development' ? { stack: info.stack } : {}),
      },
      { status: 500 }
    );
  }
}