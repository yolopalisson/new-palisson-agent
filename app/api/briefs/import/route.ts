import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { createBriefFromPrompt } from '@/lib/agents/brief';
import { fetchReadableUrl } from '@/lib/url-fetch';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_TEXT_LENGTH = 30_000;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  const mode = body.mode === 'url' ? 'url' : body.mode === 'text' ? 'text' : null;
  if (!mode) {
    return NextResponse.json(
      { error: 'mode must be "url" or "text".' },
      { status: 400 }
    );
  }

  try {
    if (mode === 'url') {
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url) {
        return NextResponse.json({ error: 'URL is required.' }, { status: 400 });
      }

      const page = await fetchReadableUrl(url);
      const content = `${page.title ? `Title: ${page.title}\n\n` : ''}${page.text}`;

      const row = await createBriefFromPrompt(
        content.slice(0, MAX_TEXT_LENGTH),
        USER_ID,
        { sourceLabel: 'Imported URL', sourceUrl: page.finalUrl }
      );

      return NextResponse.json(
        {
          brief: row,
          source: {
            title: page.title,
            url: page.finalUrl,
            truncated: page.truncated,
          },
        },
        { status: 201 }
      );
    }

    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (text.length < 20) {
      return NextResponse.json(
        { error: 'Paste at least a paragraph of content.' },
        { status: 400 }
      );
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return NextResponse.json(
        { error: `Content is too long (max ${MAX_TEXT_LENGTH.toLocaleString('en-ZA')} characters).` },
        { status: 400 }
      );
    }

    const row = await createBriefFromPrompt(text, USER_ID, {
      sourceLabel: 'Pasted content',
    });

    return NextResponse.json({ brief: row }, { status: 201 });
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