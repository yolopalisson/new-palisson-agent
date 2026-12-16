import { eq } from 'drizzle-orm';
import { db } from './index';
import { tokens } from './schema';
import { encrypt, decrypt } from '@/lib/crypto';

export async function saveEncryptedToken(userId: string, t: {
  access_token: string;
  refresh_token?: string;
  scope: string;
  expires_in: number;
}) {
  const expiresAt = new Date(Date.now() + t.expires_in * 1000);
  const existing = await db.query.tokens.findFirst({ where: eq(tokens.userId, userId) });
  const values = {
    userId,
    provider: 'google',
    accessTokenEnc: encrypt(t.access_token),
    refreshTokenEnc: t.refresh_token ? encrypt(t.refresh_token) : (existing?.refreshTokenEnc ?? null),
    scope: t.scope,
    expiresAt,
    updatedAt: new Date(),
  };
  if (existing) {
    await db.update(tokens).set(values).where(eq(tokens.userId, userId));
  } else {
    await db.insert(tokens).values(values);
  }
}

export async function getValidAccessToken(userId: string): Promise<string> {
  const row = await db.query.tokens.findFirst({ where: eq(tokens.userId, userId) });
  if (!row) throw new Error('No GA4 connection for user');

  if (row.expiresAt.getTime() - Date.now() > 60_000) {
    return decrypt(row.accessTokenEnc);
  }
  if (!row.refreshTokenEnc) throw new Error('Access token expired and no refresh token');

  const refresh = decrypt(row.refreshTokenEnc);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error('Failed to refresh GA4 token');
  const data = await res.json();
  await saveEncryptedToken(userId, {
    access_token: data.access_token,
    scope: data.scope ?? row.scope,
    expires_in: data.expires_in,
  });
  return data.access_token;
}