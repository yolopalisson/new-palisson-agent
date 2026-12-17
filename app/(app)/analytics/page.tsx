import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { tokens } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import {
  channelPerformance,
  conversionTrend,
  type AnalyticsRangeDays,
  type ChannelRow,
  type TrendRow,
} from '@/lib/ga4/queries';
import { CountUp } from '@/components/count-up';
import { StatusLive } from '@/components/status-live';
import { DisconnectGa4Button } from '@/components/disconnect-ga4-button';
import { TrendChart } from '@/components/trend-chart';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const RANGE_OPTIONS: { days: AnalyticsRangeDays; label: string }[] = [
  { days: 7, label: '7 days' },
  { days: 28, label: '28 days' },
  { days: 90, label: '90 days' },
];

function parseRange(raw?: string): AnalyticsRangeDays {
  if (raw === '7') return 7;
  if (raw === '90') return 90;
  return 28;
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string; range?: string }>;
}) {
  const sp = await searchParams;
  const rangeDays = parseRange(sp.range);

  const [tokenRow] = await db
    .select()
    .from(tokens)
    .where(eq(tokens.userId, USER_ID))
    .limit(1);

  if (!tokenRow) {
    return (
      <div className="space-y-6">
        <header className="pal-enter">
          <p className="pal-eyebrow">Live data</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
            Analytics
          </h1>
          <p className="pal-muted mt-1 text-sm sm:text-base">
            Connect your Google Analytics property to see live channel performance.
          </p>
        </header>

        {sp.error && (
          <p
            role="alert"
            className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2"
          >
            Connection error: {sp.error}
          </p>
        )}

        <div
          className="pal-card pal-enter p-6 space-y-4"
          style={{ animationDelay: '60ms' }}
        >
          <p className="text-[var(--pal-ink)]">
            Connect your Google Analytics property to see live data.
          </p>
          <Link
            href="/api/auth/google"
            className="pal-btn-primary pal-focus w-full sm:w-auto"
          >
            Connect Google Analytics
          </Link>
        </div>
      </div>
    );
  }

  let channels: ChannelRow[] = [];
  let trend: TrendRow[] = [];
  let err: string | null = null;

  try {
    [channels, trend] = await Promise.all([
      channelPerformance(USER_ID, rangeDays),
      conversionTrend(USER_ID, rangeDays),
    ]);
  } catch (e: any) {
    err = e?.message ?? 'Failed to load GA4 data';
  }

  const totalSessions =
    trend.length > 0
      ? trend.reduce((sum, r) => sum + r.sessions, 0)
      : channels.reduce((sum, c) => sum + c.sessions, 0);

  const totalConversions =
    trend.length > 0
      ? trend.reduce((sum, r) => sum + r.conversions, 0)
      : channels.reduce((sum, c) => sum + c.conversions, 0);

  const weightedEngagement =
    channels.reduce((sum, c) => sum + c.engagementRate * c.sessions, 0) /
    Math.max(
      1,
      channels.reduce((sum, c) => sum + c.sessions, 0)
    );

  const avgEngagementPct = (weightedEngagement * 100).toFixed(1);

  return (
    <div className="space-y-8 min-w-0">
      <StatusLive
        message={
          sp.connected && !err
            ? 'Google Analytics connected successfully.'
            : sp.error
              ? `Connection error: ${sp.error}`
              : ''
        }
      />

      <header className="pal-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <p className="pal-eyebrow">Live data</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
            Analytics
          </h1>
          <p className="pal-muted mt-1 text-sm">
            Last {rangeDays} days · GA4 property {process.env.GA4_PROPERTY_ID}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start">
          <span
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--pal-success-bg)] text-[var(--pal-success-text)] text-xs sm:text-sm font-semibold"
            aria-label="Google Analytics connected, read-only access"
          >
            <span
              aria-hidden="true"
              className="pal-live-dot w-2 h-2 rounded-full bg-[var(--pal-brand)]"
            />
            Connected (read-only)
          </span>
          <DisconnectGa4Button />
        </div>
      </header>

      {sp.connected && !err && (
        <p
          role="status"
          className="text-sm text-[var(--pal-success-text)] bg-[var(--pal-success-bg)] border border-[#bfe0d8] rounded-lg px-3 py-2"
        >
          Google Analytics connected successfully.
        </p>
      )}

      {err && (
        <p
          role="alert"
          className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2"
        >
          Failed to load data: {err}
        </p>
      )}

      {!err && (
        <nav
          aria-label="Date range"
          className="pal-enter flex flex-wrap items-center gap-1"
          style={{ animationDelay: '40ms' }}
        >
          {RANGE_OPTIONS.map((opt) => {
            const active = rangeDays === opt.days;
            return (
              <Link
                key={opt.days}
                href={`/analytics?range=${opt.days}`}
                aria-current={active ? 'true' : undefined}
                className={`inline-flex items-center min-h-9 px-3 py-1.5 rounded-lg text-sm pal-focus transition-colors ${
                  active
                    ? 'bg-[var(--pal-brand-soft)] text-[var(--pal-brand-ink)] font-semibold'
                    : 'text-[var(--pal-ink)] hover:bg-[var(--pal-neutral-soft)]'
                }`}
              >
                {opt.label}
              </Link>
            );
          })}
        </nav>
      )}

      {!err && (
        <section
          aria-label={`${rangeDays}-day summary`}
          className="pal-enter grid grid-cols-1 sm:grid-cols-3 gap-4"
          style={{ animationDelay: '60ms' }}
        >
          <article className="pal-card p-5 min-w-0">
            <h2 className="pal-eyebrow">Sessions ({rangeDays}d)</h2>
            <p className="text-3xl font-semibold text-[var(--pal-ink)] mt-2 tabular-nums">
              <CountUp value={totalSessions} />
            </p>
          </article>

          <article className="pal-card p-5 min-w-0">
            <h2 className="pal-eyebrow">Conversions ({rangeDays}d)</h2>
            <p className="text-3xl font-semibold text-[var(--pal-ink)] mt-2 tabular-nums">
              <CountUp value={totalConversions} />
            </p>
          </article>

          <article className="pal-card p-5 min-w-0">
            <h2 className="pal-eyebrow">Avg engagement</h2>
            <p className="text-3xl font-semibold text-[var(--pal-ink)] mt-2 tabular-nums">
              {avgEngagementPct}%
            </p>
          </article>
        </section>
      )}

      {!err && trend.length > 0 && (
        <section
          aria-labelledby="trend-heading"
          className="space-y-3 pal-enter min-w-0"
          style={{ animationDelay: '100ms' }}
        >
          <h2
            id="trend-heading"
            className="text-lg font-semibold text-[var(--pal-ink)]"
          >
            Trend
          </h2>
          <TrendChart trend={trend} rangeDays={rangeDays} />
        </section>
      )}

      <section
        aria-labelledby="channels-heading"
        className="space-y-3 pal-enter min-w-0"
        style={{ animationDelay: '140ms' }}
      >
        <h2
          id="channels-heading"
          className="text-lg font-semibold text-[var(--pal-ink)]"
        >
          Channel performance
        </h2>

        <div
          className="pal-card overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pal-ring)]"
          tabIndex={0}
          role="region"
          aria-label="Channel performance table, scroll horizontally if needed"
        >
          <table className="w-full min-w-[620px] text-sm">
            <caption className="sr-only">
              Channel performance for the last {rangeDays} days, sorted by conversions
            </caption>
            <thead className="bg-[rgba(246,244,239,0.74)] text-[var(--pal-ink)] border-b border-[var(--pal-border)]">
              <tr>
                <th scope="col" className="text-left px-4 py-3 font-semibold">
                  Channel
                </th>
                <th scope="col" className="text-right px-4 py-3 font-semibold">
                  Sessions
                </th>
                <th scope="col" className="text-right px-4 py-3 font-semibold">
                  Conversions
                </th>
                <th scope="col" className="text-right px-4 py-3 font-semibold">
                  Engagement
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--pal-border)] tabular-nums">
              {channels.map((c, i) => (
                <tr
                  key={i}
                  className="pal-enter hover:bg-[var(--pal-paper)]/60 transition-colors"
                  style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                >
                  <td className="px-4 py-3 font-medium text-[var(--pal-ink)]">
                    {c.channel || '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {c.sessions.toLocaleString('en-ZA')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {c.conversions.toLocaleString('en-ZA')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {(c.engagementRate * 100).toFixed(1)}%
                  </td>
                </tr>
              ))}

              {channels.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center pal-muted">
                    No data yet for the last {rangeDays} days.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}