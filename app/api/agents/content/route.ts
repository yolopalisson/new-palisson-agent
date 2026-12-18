import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { generateContentPack } from '@/lib/agents/content';
import { isContentChannel, type ContentChannel } from '@/lib/content-channels';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  if (!body.briefId || typeof body.briefId !== 'string') {
    return NextResponse.json({ error: 'briefId is required.' }, { status: 400 });
  }

  let channels: ContentChannel[] | undefined;

  if (Array.isArray(body.channels)) {
    const filtered: ContentChannel[] = (body.channels as unknown[]).filter(
      isContentChannel
    );

    if (filtered.length === 0) {
      return NextResponse.json(
        { error: 'Select at least one valid channel.' },
        { status: 400 }
      );
    }

    channels = filtered;
  }

  try {
    const artifact = await generateContentPack({
      briefId: body.briefId,
      userId: USER_ID,
      channels,
    });
    return NextResponse.json(artifact, { status: 201 });
  } catch (e: any) {
    const cause = e?.cause;
    const message = cause?.message ?? e?.message ?? 'Content generation failed';
    console.error('POST /api/agents/content failed:', message, cause);
    return NextResponse.json(
      {
        error: message,
        ...(process.env.NODE_ENV === 'development'
          ? { stack: String(e?.stack ?? e) }
          : {}),
      },
      { status: 500 }
    );
  }
}