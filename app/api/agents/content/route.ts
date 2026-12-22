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
    const raw = e?.message ?? 'Agent failed';
    console.error('POST /api/briefs failed:', raw);

    const quota = /quota|rate.?limit|free_tier|429/i.test(raw);
    const billing = /insufficient balance|402|billing/i.test(raw);
    const auth = /api key|unauthorized|401/i.test(raw);

    const userMessage = quota
      ? 'AI quota reached across providers. Add credit to one provider or try again later.'
      : billing
        ? 'AI providers have no credit remaining. Top up Groq or OpenRouter and try again.'
        : auth
          ? 'An AI provider key is missing or invalid. Check GROQ_API_KEY and OPENROUTER_API_KEY.'
          : 'The AI provider is temporarily unavailable. Please try again.';

    return NextResponse.json(
      { error: userMessage },
      { status: quota || billing ? 503 : auth ? 500 : 502 }
    );
  }
}