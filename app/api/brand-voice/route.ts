import { NextResponse } from 'next/server';
import { USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import {
  DEFAULT_BRAND_VOICE,
  getBrandVoice,
  normalizeBrandVoice,
  saveBrandVoice,
} from '@/lib/brand-voice';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const profile = await getBrandVoice(USER_ID);
    return NextResponse.json({ profile, defaults: DEFAULT_BRAND_VOICE });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? 'Failed to load brand voice' },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
  if (!summary) {
    return NextResponse.json(
      { error: 'Brand positioning / summary is required.' },
      { status: 400 }
    );
  }

  try {
    const saved = await saveBrandVoice(USER_ID, body);
    await writeAudit({
      userId: USER_ID,
      actor: 'user:palisson',
      action: 'update_brand_voice',
      targetType: 'brand_voice',
      targetId: USER_ID,
      metadata: {
        attributesCount: saved.attributes.length,
        bannedPhrasesCount: saved.bannedPhrases.length,
      },
    });
    return NextResponse.json({ profile: saved });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? 'Failed to save brand voice' },
      { status: 500 }
    );
  }
}