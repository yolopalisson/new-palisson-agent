import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { tokens } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';
import { channelPerformance, type ChannelRow } from '@/lib/ga4/queries';

export const dynamic = 'force-dynamic';

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const [tokenRow] = await db.select().from(tokens).where(eq(tokens.userId, USER_ID)).limit(1);

  if (!tokenRow) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">Analytics</h1>
        {sp.error && <p role="alert" className="text-sm text-red-700">Connection error: {sp.error}</p>}
        <div className="bg-white border border-neutral-200 rounded-xl p-6">
          <p className="text-neutral-700 mb-4">Connect your Google Analytics property to see live data.</p>
          <Link
            href="/api/auth/google"
            className="inline-block px-4 py-2 bg-neutral-900 text-white rounded-lg font-medium hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
          >
            Connect Google Analytics
          </Link>
        </div>
      </div>
    );
  }

  let channels: ChannelRow[] = [];
  let err: string | null = null;
  try {
    channels = await channelPerformance(USER_ID);
  } catch (e: any) {
    err = e?.message ?? 'Failed to load GA4 data';
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Analytics</h1>
          <p className="text-neutral-600 mt-1">Last 28 days · GA4 property {process.env.GA4_PROPERTY_ID}</p>
        </div>
        <span
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-sm font-medium"
          aria-label="Google Analytics connected (read-only)"
        >
          <span aria-hidden="true" className="w-2 h-2 rounded-full bg-emerald-600" />
          Connected (read-only)
        </span>
      </header>

      {sp.connected && !err && (
        <p className="text-sm text-emerald-700">Google Analytics connected successfully.</p>
      )}
      {err && (
        <p role="alert" className="text-sm text-red-700">Failed to load data: {err}</p>
      )}

      <section aria-labelledby="channels-heading">
        <h2 id="channels-heading" className="text-lg font-semibold mb-3">Channel performance</h2>
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-neutral-700">
              <tr>
                <th scope="col" className="text-left px-4 py-2 font-medium">Channel</th>
                <th scope="col" className="text-right px-4 py-2 font-medium">Sessions</th>
                <th scope="col" className="text-right px-4 py-2 font-medium">Conversions</th>
                <th scope="col" className="text-right px-4 py-2 font-medium">Engagement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {channels.map((c, i) => (
                <tr key={i}>
                  <td className="px-4 py-2">{c.channel || '—'}</td>
                  <td className="px-4 py-2 text-right">{c.sessions.toLocaleString()}</td>
                  <td className="px-4 py-2 text-right">{c.conversions.toLocaleString()}</td>
                  <td className="px-4 py-2 text-right">{(c.engagementRate * 100).toFixed(1)}%</td>
                </tr>
              ))}
              {channels.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-neutral-500">No data yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}