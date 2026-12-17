import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { saveEncryptedToken } from '@/lib/db/tokens';
import { writeAudit } from '@/lib/audit';
import { USER_ID } from '@/lib/auth';
import { getBaseUrl } from '@/lib/base-url';

export async function GET(req: Request) {
  const base = getBaseUrl();
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error) {
    return NextResponse.redirect(
      new URL(`/analytics?error=${encodeURIComponent(error)}`, base)
    );
  }

  const c = await cookies();
  const cookieState = c.get('ga_state')?.value;
  const verifier = c.get('ga_verifier')?.value;
  c.delete('ga_state');
  c.delete('ga_verifier');

  if (!code || !state || state !== cookieState || !verifier) {
    return NextResponse.redirect(new URL('/analytics?error=state_mismatch', base));
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(new URL('/analytics?error=token_exchange', base));
  }

  const tokens = await tokenRes.json();
  await saveEncryptedToken(USER_ID, tokens);

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'connect_ga4',
    targetType: 'oauth',
    metadata: { scope: tokens.scope },
  });

  return NextResponse.redirect(new URL('/analytics?connected=1', base));
}