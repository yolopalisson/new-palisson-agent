import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { tokens } from '@/lib/db/schema';
import {
  channelPerformance,
  conversionTrend,
  type AnalyticsRangeDays,
  type ChannelRow,
  type TrendRow,
} from './queries';

const GA4_TIMEOUT_MS = 10_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('GA4 request timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export type AnalyticsSnapshot =
  | { connected: false; reason: 'not_connected' | 'error' }
  | { connected: true; channels: ChannelRow[]; trend: TrendRow[] };

export async function getAnalyticsSnapshot(
  userId: string,
  days: AnalyticsRangeDays = 28
): Promise<AnalyticsSnapshot> {
  const [tokenRow] = await db
    .select()
    .from(tokens)
    .where(eq(tokens.userId, userId))
    .limit(1);

  if (!tokenRow) return { connected: false, reason: 'not_connected' };

  try {
    const [channels, trend] = await withTimeout(
      Promise.all([channelPerformance(userId, days), conversionTrend(userId, days)]),
      GA4_TIMEOUT_MS
    );
    return { connected: true, channels, trend };
  } catch {
    return { connected: false, reason: 'error' };
  }
}