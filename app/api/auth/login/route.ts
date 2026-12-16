import { NextResponse } from 'next/server';
import { createSession, setSessionCookie, USER_ID } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';

export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({}));
  if (!password || password !== process.env.APP_PASSWORD) {
    return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
  }
  const token = await createSession();
  await setSessionCookie(token);
  await writeAudit({ userId: USER_ID, actor: 'user:palisson', action: 'sign_in' });
  return NextResponse.json({ ok: true });
}