import Link from 'next/link';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { tokens, briefs } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [tokenRow] = await db.select().from(tokens).where(eq(tokens.userId, USER_ID)).limit(1);
  const [briefCountRow] = await db.select({ count: sql<number>`count(*)::int` }).from(briefs).where(eq(briefs.userId, USER_ID));

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-neutral-600 mt-1">Palisson Tech & Media marketing agent.</p>
      </header>

      <section aria-labelledby="connections-heading" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <h2 id="connections-heading" className="sr-only">Connections</h2>

        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <h3 className="text-sm font-medium text-neutral-600">Google Analytics</h3>
          {tokenRow ? (
            <>
              <p className="text-lg font-semibold text-emerald-700 mt-1">Connected</p>
              <Link href="/analytics" className="inline-block mt-3 text-sm font-medium text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded">
                View analytics →
              </Link>
            </>
          ) : (
            <>
              <p className="text-lg font-semibold text-neutral-900 mt-1">Not connected</p>
              <Link href="/analytics" className="inline-block mt-3 text-sm font-medium text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded">
                Connect Google Analytics →
              </Link>
            </>
          )}
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <h3 className="text-sm font-medium text-neutral-600">Briefs</h3>
          <p className="text-lg font-semibold text-neutral-900 mt-1">{briefCountRow?.count ?? 0}</p>
          <Link href="/briefs" className="inline-block mt-3 text-sm font-medium text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded">
            Manage briefs →
          </Link>
        </div>
      </section>
    </div>
  );
}