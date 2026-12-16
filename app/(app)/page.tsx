import Link from 'next/link';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts, briefs } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { getAnalyticsSnapshot } from '@/lib/ga4/snapshot';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [
    snapshot,
    pendingApprovalsRows,
    briefCountRows,
    researchCountRows,
    recentBriefs,
  ] = await Promise.all([
    getAnalyticsSnapshot(USER_ID),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(artifacts)
      .where(
        and(
          eq(artifacts.userId, USER_ID),
          eq(artifacts.requiresApproval, true),
          eq(artifacts.status, 'draft')
        )
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(briefs)
      .where(eq(briefs.userId, USER_ID)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(artifacts)
      .where(and(eq(artifacts.userId, USER_ID), eq(artifacts.type, 'research'))),
    db
      .select()
      .from(briefs)
      .where(eq(briefs.userId, USER_ID))
      .orderBy(desc(briefs.updatedAt))
      .limit(5),
  ]);

  const pendingApprovals = pendingApprovalsRows[0]?.count ?? 0;
  const briefCount = briefCountRows[0]?.count ?? 0;
  const researchCount = researchCountRows[0]?.count ?? 0;

  const totalSessions = snapshot.connected
    ? snapshot.trend.reduce((sum, r) => sum + r.sessions, 0)
    : 0;
  const totalConversions = snapshot.connected
    ? snapshot.trend.reduce((sum, r) => sum + r.conversions, 0)
    : 0;
  const topChannel = snapshot.connected ? snapshot.channels[0] ?? null : null;

  return (
    <div className="space-y-8">
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-neutral-600 mt-1">Palisson Tech & Media marketing agent.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/briefs"
            className="px-4 py-2 bg-neutral-900 text-white rounded-lg text-sm font-medium hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
          >
            New brief
          </Link>
          <Link
            href="/research"
            className="px-4 py-2 border border-neutral-300 bg-white rounded-lg text-sm font-medium hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
          >
            Run research
          </Link>
        </div>
      </header>

      <section aria-labelledby="overview-heading" className="space-y-4">
        <h2 id="overview-heading" className="sr-only">Overview</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <article className="md:col-span-2 bg-white border border-neutral-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-sm font-medium text-neutral-600">Google Analytics</h3>
                {snapshot.connected ? (
                  <span
                    className="inline-flex items-center gap-2 mt-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-medium"
                    aria-label="Google Analytics connected (read-only)"
                  >
                    <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Connected (read-only)
                  </span>
                ) : (
                  <p className="text-lg font-semibold text-neutral-900 mt-1">Not connected</p>
                )}
              </div>
              <Link
                href="/analytics"
                className="text-sm font-medium text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded"
              >
                {snapshot.connected ? 'View analytics →' : 'Connect in Analytics →'}
              </Link>
            </div>

            {snapshot.connected ? (
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <dt className="text-neutral-500">Sessions (28d)</dt>
                  <dd className="text-2xl font-semibold text-neutral-900 mt-0.5">
                    {totalSessions.toLocaleString('en-ZA')}
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Conversions (28d)</dt>
                  <dd className="text-2xl font-semibold text-neutral-900 mt-0.5">
                    {totalConversions.toLocaleString('en-ZA')}
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Top channel</dt>
                  <dd className="text-lg font-semibold text-neutral-900 mt-0.5 truncate">
                    {topChannel
                      ? `${topChannel.channel} (${topChannel.sessions.toLocaleString('en-ZA')} sessions)`
                      : '—'}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-neutral-600">
                Connect your GA4 property so recommendations and outreach are grounded in live data.
              </p>
            )}
          </article>

          <article className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium text-neutral-600">Pending approvals</h3>
              <p className="text-3xl font-semibold text-neutral-900 mt-1">{pendingApprovals}</p>
              <p className="text-sm text-neutral-600 mt-1">
                {pendingApprovals === 1 ? 'Outreach draft waiting' : 'Outreach drafts waiting'}
              </p>
            </div>
            <Link
              href="/approvals"
              className="text-sm font-medium text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded"
            >
              {pendingApprovals > 0 ? 'Review approvals →' : 'Open approvals →'}
            </Link>
          </article>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <article className="bg-white border border-neutral-200 rounded-xl p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium text-neutral-600">Briefs</h3>
              <p className="text-2xl font-semibold text-neutral-900 mt-1">{briefCount}</p>
            </div>
            <Link
              href="/briefs"
              className="text-sm font-medium text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded"
            >
              Manage briefs →
            </Link>
          </article>

          <article className="bg-white border border-neutral-200 rounded-xl p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium text-neutral-600">Research documents</h3>
              <p className="text-2xl font-semibold text-neutral-900 mt-1">{researchCount}</p>
            </div>
            <Link
              href="/research"
              className="text-sm font-medium text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded"
            >
              Open research →
            </Link>
          </article>
        </div>
      </section>

      <section aria-labelledby="recent-briefs-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2 id="recent-briefs-heading" className="text-lg font-semibold">Recent briefs</h2>
          <Link
            href="/briefs"
            className="text-sm font-medium text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded"
          >
            View all briefs →
          </Link>
        </div>

        {recentBriefs.length === 0 ? (
          <div className="bg-white border border-neutral-200 rounded-xl p-5">
            <p className="text-sm text-neutral-600">
              No briefs yet.{' '}
              <Link
                href="/briefs"
                className="underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded"
              >
                Create your first brief →
              </Link>
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {recentBriefs.map((b) => {
              const objective = (b.payload as any)?.objective as string | undefined;
              return (
                <li key={b.id}>
                  <Link
                    href={`/briefs/${b.id}`}
                    className="block bg-white border border-neutral-200 rounded-xl p-4 hover:border-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-medium text-neutral-900">{b.title}</span>
                      <span className="text-xs uppercase tracking-wide text-neutral-500">{b.status}</span>
                    </div>
                    {objective && (
                      <p className="text-sm text-neutral-600 mt-1 line-clamp-2">{objective}</p>
                    )}
                    <p className="text-xs text-neutral-500 mt-2">
                      Updated{' '}
                      {new Date(b.updatedAt).toLocaleDateString('en-ZA', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}