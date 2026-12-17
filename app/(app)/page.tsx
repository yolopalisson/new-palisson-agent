import { Suspense } from 'react';
import Link from 'next/link';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts, briefs } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { getAnalyticsSnapshot } from '@/lib/ga4/snapshot';
import { CountUp } from '@/components/count-up';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

async function AnalyticsCard() {
  const snapshot = await getAnalyticsSnapshot(USER_ID);

  if (!snapshot.connected) {
    const unavailable = snapshot.reason === 'error';

    return (
      <article className="pal-card p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div>
          <h3 className="pal-eyebrow">Google Analytics</h3>
          <p className="text-lg font-semibold text-[var(--pal-ink)] mt-1">
            {unavailable ? 'Analytics temporarily unavailable' : 'Not connected'}
          </p>
          <p className="text-sm pal-muted mt-1">
            {unavailable
              ? 'The GA4 request failed or timed out. Try again from the Analytics page.'
              : 'Connect your GA4 property to ground recommendations and outreach in live data.'}
          </p>
        </div>

        <Link href="/analytics" className="pal-link text-sm pal-focus rounded">
          {unavailable ? 'Retry in Analytics →' : 'Connect in Analytics →'}
        </Link>
      </article>
    );
  }

  const totalSessions = snapshot.trend.reduce((sum, r) => sum + r.sessions, 0);
  const totalConversions = snapshot.trend.reduce((sum, r) => sum + r.conversions, 0);
  const topChannel = snapshot.channels[0] ?? null;

  return (
    <article className="pal-card p-5 sm:p-6 flex flex-col justify-between gap-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="pal-eyebrow">Google Analytics</h3>
          <span
            className="inline-flex items-center gap-2 mt-2 px-2.5 py-1 rounded-full bg-[var(--pal-success-bg)] text-[var(--pal-success-text)] text-xs font-semibold"
            aria-label="Google Analytics connected, read-only access"
          >
            <span
              aria-hidden="true"
              className="pal-live-dot w-1.5 h-1.5 rounded-full bg-[var(--pal-brand)]"
            />
            Connected (read-only)
          </span>
        </div>

        <Link href="/analytics" className="pal-link text-sm pal-focus rounded">
          View analytics →
        </Link>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="pal-card-muted p-4">
          <dt className="text-xs font-medium pal-muted">Sessions (28d)</dt>
          <dd className="text-2xl font-semibold text-[var(--pal-ink)] mt-1 tabular-nums">
            <CountUp value={totalSessions} />
          </dd>
        </div>

        <div className="pal-card-muted p-4">
          <dt className="text-xs font-medium pal-muted">Conversions (28d)</dt>
          <dd className="text-2xl font-semibold text-[var(--pal-ink)] mt-1 tabular-nums">
            <CountUp value={totalConversions} />
          </dd>
        </div>

        <div className="pal-card-muted p-4">
          <dt className="text-xs font-medium pal-muted">Top channel</dt>
          <dd className="text-base font-semibold text-[var(--pal-ink)] mt-1 break-words">
            {topChannel ? (
              <>
                {topChannel.channel} (<CountUp value={topChannel.sessions} /> sessions)
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
      </dl>
    </article>
  );
}

function AnalyticsCardSkeleton() {
  return (
    <div className="pal-card p-5 sm:p-6 space-y-5" aria-hidden="true">
      <div className="space-y-2">
        <div className="pal-skeleton h-3 w-28" />
        <div className="pal-skeleton h-6 w-40" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="pal-card-muted p-4 space-y-2">
            <div className="pal-skeleton h-3 w-20" />
            <div className="pal-skeleton h-8 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function HomePage() {
  const [pendingApprovalsRows, briefCountRows, researchCountRows, recentBriefs] =
    await Promise.all([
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
        .where(
          and(eq(artifacts.userId, USER_ID), eq(artifacts.type, 'research'))
        ),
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

  return (
    <div className="space-y-8 sm:space-y-10">
      <header className="pal-enter flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="pal-eyebrow">Studio overview</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
            Dashboard
          </h1>
          <p className="pal-muted mt-1 text-sm sm:text-base">
            Palisson Tech &amp; Media marketing agent.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-row sm:w-auto">
          <Link href="/briefs" className="pal-btn-primary pal-focus w-full sm:w-auto">
            New brief
          </Link>
          <Link href="/research" className="pal-btn-secondary pal-focus w-full sm:w-auto">
            Run research
          </Link>
        </div>
      </header>

      <section aria-labelledby="overview-heading" className="space-y-4">
        <h2 id="overview-heading" className="sr-only">
          Overview
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <Suspense fallback={<AnalyticsCardSkeleton />}>
              <AnalyticsCard />
            </Suspense>
          </div>

          <article className="pal-card p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h3 className="pal-eyebrow">Pending approvals</h3>
              <p className="text-4xl font-semibold text-[var(--pal-ink)] mt-2 tabular-nums">
                <CountUp value={pendingApprovals} />
              </p>
              <p className="text-sm pal-muted mt-1">
                {pendingApprovals === 1
                  ? 'Outreach draft waiting'
                  : 'Outreach drafts waiting'}
              </p>
            </div>

            <Link href="/approvals" className="pal-link text-sm pal-focus rounded">
              {pendingApprovals > 0 ? 'Review approvals →' : 'Open approvals →'}
            </Link>
          </article>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <article className="pal-card p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="pal-eyebrow">Briefs</h3>
              <p className="text-3xl font-semibold text-[var(--pal-ink)] mt-1 tabular-nums">
                <CountUp value={briefCount} />
              </p>
            </div>

            <Link href="/briefs" className="pal-link text-sm pal-focus rounded">
              Manage briefs →
            </Link>
          </article>

          <article className="pal-card p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="pal-eyebrow">Research documents</h3>
              <p className="text-3xl font-semibold text-[var(--pal-ink)] mt-1 tabular-nums">
                <CountUp value={researchCount} />
              </p>
            </div>

            <Link href="/research" className="pal-link text-sm pal-focus rounded">
              Open research →
            </Link>
          </article>
        </div>
      </section>

      <section aria-labelledby="recent-briefs-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="recent-briefs-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
            Recent briefs
          </h2>

          <Link href="/briefs" className="pal-link text-sm pal-focus rounded">
            View all →
          </Link>
        </div>

        {recentBriefs.length === 0 ? (
          <div className="pal-card p-6">
            <p className="text-sm pal-muted">
              No briefs yet.{' '}
              <Link href="/briefs" className="pal-link pal-focus rounded">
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
                    className="pal-card pal-card-interactive block p-4 sm:p-5 pal-focus"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <span className="font-semibold text-[var(--pal-ink)]">{b.title}</span>
                      <span className="text-xs uppercase tracking-wide px-2 py-0.5 rounded pal-badge-draft shrink-0">
                        {b.status}
                      </span>
                    </div>

                    {objective && (
                      <p className="text-sm pal-muted mt-1.5 line-clamp-2">{objective}</p>
                    )}

                    <p className="text-xs pal-muted mt-2.5">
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