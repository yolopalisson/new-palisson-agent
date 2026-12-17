import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { enrichArtifactWithBrandCheck, getBrandVoice } from '@/lib/brand-voice';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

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
    message: cause?.message ?? err?.message ?? 'Failed to load research',
    code: cause?.code,
    detail: cause?.detail,
    hint: cause?.hint,
    stack:
      process.env.NODE_ENV === 'development'
        ? (err?.stack ?? String(e))
        : undefined,
  };
}

export async function GET() {
  try {
    const [rows, brand] = await Promise.all([
      db
        .select()
        .from(artifacts)
        .where(and(eq(artifacts.userId, USER_ID), eq(artifacts.type, 'research')))
        .orderBy(desc(artifacts.createdAt))
        .limit(50),
      getBrandVoice(USER_ID),
    ]);

    return NextResponse.json(rows.map((r) => enrichArtifactWithBrandCheck(r, brand)));
  } catch (e: unknown) {
    const info = describeError(e);
    console.error('GET /api/research failed:', info);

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