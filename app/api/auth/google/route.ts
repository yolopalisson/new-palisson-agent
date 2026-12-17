import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSession } from '@/lib/auth';
import { getBaseUrl } from '@/lib/base-url';

export async function GET() {
  const base = getBaseUrl();
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL('/login', base));

  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('base64url');

  const c = await cookies();
  const secure = process.env.NODE_ENV === 'production';
  c.set('ga_verifier', verifier, {
    httpOnly: true,
    secure,
    path: '/',
    maxAge: 600,
    sameSite: 'lax',
  });
  c.set('ga_state', state, {
    httpOnly: true,
    secure,
    path: '/',
    maxAge: 600,
    sameSite: 'lax',
  });

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID!);
  url.searchParams.set('redirect_uri', process.env.GOOGLE_REDIRECT_URI!);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'https://www.googleapis.com/auth/analytics.readonly');
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', state);
  return NextResponse.redirect(url.toString());
}