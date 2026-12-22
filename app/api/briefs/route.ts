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
    return NextResponse.json(
      { error: 'Provide a prompt of at least 5 characters.' },
      { status: 400 }
    );
  }

  try {
    const row = await createBriefFromPrompt(body.prompt.trim(), USER_ID);
    return NextResponse.json(row, { status: 201 });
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