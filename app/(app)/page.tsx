import Link from 'next/link';
import { and, desc, eq, sql } from 'drizzle-orm';
import { CheckCircle2, Circle, ArrowRight } from 'lucide-react';
import { db } from '@/lib/db';
import { artifacts, briefs, brandVoice } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { getAnalyticsSnapshot } from '@/lib/ga4/snapshot';
import { CountUp } from '@/components/count-up';
import { BriefCompletenessBadge } from '@/components/brief-completeness-badge';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [
    snapshot,
    pendingApprovalsRows,
    briefCountRows,
    researchCountRows,
    recentBriefs,
    brandVoiceRows,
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
    db
      .select({ userId: brandVoice.userId })
      .from(brandVoice)
      .where(eq(brandVoice.userId, USER_ID))
      .limit(1),
  ]);

  const pendingApprovals = pendingApprovalsRows[0]?.count ?? 0;
  const briefCount = briefCountRows[0]?.count ?? 0;
  const researchCount = researchCountRows[0]?.count ?? 0;
  const hasBrandVoice = brandVoiceRows.length > 0;
  const emailConfigured = Boolean(
    process.env.TITAN_SMTP_HOST &&
      process.env.TITAN_SMTP_USER &&
      process.env.TITAN_SMTP_PASS &&
      process.env.TITAN_FROM_ADDRESS
  );

  const totalSessions = snapshot.connected
    ? snapshot.trend.reduce((sum, r) => sum + r.sessions, 0)
    : 0;
  const totalConversions = snapshot.connected
    ? snapshot.trend.reduce((sum, r) => sum + r.conversions, 0)
    : 0;
  const topChannel = snapshot.connected ? snapshot.channels[0] ?? null : null;

  const checklist = [
    {
      key: 'ga4',
      title: 'Connect Google Analytics',
      description:
        'Read-only GA4 access grounds recommendations and outreach in live data.',
      done: snapshot.connected,
      href: '/analytics',
      action: snapshot.connected ? 'View analytics' : 'Connect GA4',
    },
    {
      key: 'brand',
      title: 'Set up brand voice',
      description:
        'Store your positioning, tone attributes, banned phrases, and proof points for every agent.',
      done: hasBrandVoice,
      href: '/brand-voice',
      action: hasBrandVoice ? 'Review brand voice' : 'Set up brand voice',
    },
    {
      key: 'brief',
      title: 'Create your first brief',
      description:
        'Turn a rough campaign idea into a structured brief with objective, KPIs, and constraints.',
      done: briefCount > 0,
      href: '/briefs',
      action: briefCount > 0 ? 'Manage briefs' : 'Create brief',
    },
    {
      key: 'research',
      title: 'Run competitor research',
      description:
        'Produce a source-cited briefing document from open-web research.',
      done: researchCount > 0,
      href: '/research',
      action: researchCount > 0 ? 'Open research' : 'Run research',
    },
    {
      key: 'email',
      title: 'Configure email delivery',
      description:
        'Add Titan SMTP credentials and send a test email before approving outreach.',
      done: emailConfigured,
      href: '/approvals',
      action: emailConfigured ? 'Open email test' : 'Configure email',
    },
  ];

  const doneCount = checklist.filter((item) => item.done).length;
  const showChecklist = doneCount < checklist.length;
  const progressPct = Math.round((doneCount / checklist.length) * 100);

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

      {showChecklist && (
        <section
          aria-labelledby="onboarding-heading"
          className="pal-card pal-enter p-5 sm:p-6 space-y-4"
          style={{ animationDelay: '40ms' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="onboarding-heading"
                className="text-lg font-semibold text-[var(--pal-ink)]"
              >
                Setup checklist
              </h2>
              <p className="text-sm pal-muted mt-1">
                {doneCount} of {checklist.length} steps complete. Finish setup so every
                agent has what it needs.
              </p>
            </div>
            <div
              className="w-full sm:w-48 h-2 rounded-full bg-[var(--pal-neutral-soft)] overflow-hidden shrink-0"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={checklist.length}
              aria-valuenow={doneCount}
              aria-label={`Setup progress: ${doneCount} of ${checklist.length} complete`}
            >
              <div
                className="h-full bg-[var(--pal-brand)] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {checklist.map((item) => (
              <li
                key={item.key}
                className={`rounded-xl border p-4 flex flex-col gap-3 min-w-0 ${
                  item.done ? 'pal-card-muted' : 'pal-card'
                }`}
              >
                <div className="flex items-start gap-3">
                  {item.done ? (
                    <CheckCircle2
                      aria-hidden="true"
                      className="w-5 h-5 text-[var(--pal-brand)] shrink-0 mt-0.5"
                    />
                  ) : (
                    <Circle
                      aria-hidden="true"
                      className="w-5 h-5 text-[var(--pal-muted)] shrink-0 mt-0.5"
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm text-[var(--pal-ink)] break-words">
                      {item.title}
                      <span className="sr-only">
                        {item.done ? ' — completed' : ' — pending'}
                      </span>
                    </h3>
                    <p className="text-xs pal-muted mt-1 leading-relaxed break-words">
                      {item.description}
                    </p>
                  </div>
                </div>

                <Link
                  href={item.href}
                  className={`${
                    item.done
                      ? 'pal-btn-compact pal-btn-secondary'
                      : 'pal-btn-compact pal-btn-primary'
                  } pal-focus w-full sm:w-auto justify-center`}
                >
                  {item.action}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="overview-heading" className="space-y-4">
        <h2 id="overview-heading" className="sr-only">
          Overview
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <article
            className="pal-enter lg:col-span-2 pal-card p-5 sm:p-6 flex flex-col justify-between gap-5"
            style={{ animationDelay: '60ms' }}
          >
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="pal-eyebrow">Google Analytics</h3>
                {snapshot.connected ? (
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
                ) : (
                  <p className="text-lg font-semibold text-[var(--pal-ink)] mt-1">
                    Not connected
                  </p>
                )}
              </div>
              <Link href="/analytics" className="pal-link text-sm pal-focus rounded">
                {snapshot.connected ? 'View analytics →' : 'Connect in Analytics →'}
              </Link>
            </div>

            {snapshot.connected ? (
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
            ) : (
              <p className="text-sm pal-muted">
                Connect your GA4 property so recommendations and outreach are grounded in live data.
              </p>
            )}
          </article>

          <article
            className="pal-enter pal-card p-5 sm:p-6 flex flex-col justify-between gap-4"
            style={{ animationDelay: '120ms' }}
          >
            <div>
              <h3 className="pal-eyebrow">Pending approvals</h3>
              <p className="text-4xl font-semibold text-[var(--pal-ink)] mt-2 tabular-nums">
                <CountUp value={pendingApprovals} />
              </p>
              <p className="text-sm pal-muted mt-1">
                {pendingApprovals === 1 ? 'Outreach draft waiting' : 'Outreach drafts waiting'}
              </p>
            </div>
            <Link href="/approvals" className="pal-link text-sm pal-focus rounded">
              {pendingApprovals > 0 ? 'Review approvals →' : 'Open approvals →'}
            </Link>
          </article>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <article
            className="pal-enter pal-card p-5 flex items-center justify-between gap-4"
            style={{ animationDelay: '180ms' }}
          >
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

          <article
            className="pal-enter pal-card p-5 flex items-center justify-between gap-4"
            style={{ animationDelay: '220ms' }}
          >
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

      <section
        aria-labelledby="recent-briefs-heading"
        className="space-y-4 pal-enter"
        style={{ animationDelay: '260ms' }}
      >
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
            {recentBriefs.map((b, i) => {
              const bp = (b.payload ?? {}) as any;
              const snippet = (bp.summary ?? bp.objective) as string | undefined;
              return (
                <li
                  key={b.id}
                  className="pal-enter"
                  style={{ animationDelay: `${300 + Math.min(i, 5) * 45}ms` }}
                >
                  <Link
                    href={`/briefs/${b.id}`}
                    className="pal-card pal-card-interactive block p-4 sm:p-5 pal-focus"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <span className="font-semibold text-[var(--pal-ink)]">{b.title}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <BriefCompletenessBadge brief={b as any} />
                        <span className="text-xs uppercase tracking-wide px-2 py-0.5 rounded pal-badge-draft">
                          {b.status}
                        </span>
                      </div>
                    </div>
                    {snippet && (
                      <p className="text-sm pal-muted mt-1.5 line-clamp-2">{snippet}</p>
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