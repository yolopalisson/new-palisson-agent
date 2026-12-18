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
    const cause = e?.cause;
    const message = cause?.message ?? e?.message ?? 'Import failed';
    console.error('POST /api/briefs/import failed:', message, cause);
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