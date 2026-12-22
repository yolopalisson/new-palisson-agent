import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { draftOutreach } from '@/lib/agents/outreach';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!body.briefId || typeof body.to !== 'string' || !EMAIL_RE.test(body.to)) {
    return NextResponse.json(
      { error: 'briefId and a valid recipient email (to) are required.' },
      { status: 400 }
    );
  }
  try {
    const artifact = await draftOutreach({
      briefId: body.briefId,
      userId: USER_ID,
      to: body.to.trim(),
      recipientName: typeof body.recipientName === 'string' ? body.recipientName.trim() : undefined,
      notes: typeof body.notes === 'string' ? body.notes.trim() : undefined,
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