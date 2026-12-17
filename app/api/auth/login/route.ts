import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createSession, setSessionCookie, USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { checkRateLimit } from '@/lib/rate-limit';

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export async function POST(req: Request) {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

  const limit = checkRateLimit(`login:${ip}`);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many attempts. Try again later.' },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSec ?? 60) },
      }
    );
  }

  const body = await req.json().catch(() => ({}));
  const password = typeof body.password === 'string' ? body.password : '';

  const expected = process.env.APP_PASSWORD ?? '';
  if (!expected || !safeEqual(password, expected)) {
    return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
  }

  const token = await createSession();
  await setSessionCookie(token);
  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'sign_in',
  });

  return NextResponse.json({ ok: true });
}