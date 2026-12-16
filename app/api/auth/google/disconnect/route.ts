import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { tokens } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { decrypt } from '@/lib/crypto';
import { writeAudit } from '@/lib/audit';

export async function POST() {
  const [row] = await db.select().from(tokens).where(eq(tokens.userId, USER_ID)).limit(1);

  if (row?.refreshTokenEnc) {
    try {
      const refreshToken = decrypt(row.refreshTokenEnc);
      await fetch(
        `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
        }
      );
    } catch {
      // Best-effort revoke; still remove the local token below
    }
  }

  await db.delete(tokens).where(eq(tokens.userId, USER_ID));

  await writeAudit({
    userId: USER_ID,
    actor: 'user:palisson',
    action: 'disconnect_ga4',
    targetType: 'oauth',
    metadata: { hadToken: !!row },
  });

  return NextResponse.json({ ok: true });
}