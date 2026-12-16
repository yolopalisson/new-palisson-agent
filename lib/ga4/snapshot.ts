import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { tokens } from '@/lib/db/schema';
import { channelPerformance, conversionTrend, type ChannelRow, type TrendRow } from './queries';

export type AnalyticsSnapshot =
  | { connected: false }
  | { connected: true; channels: ChannelRow[]; trend: TrendRow[] };

export async function getAnalyticsSnapshot(userId: string): Promise<AnalyticsSnapshot> {
  const [tokenRow] = await db.select().from(tokens).where(eq(tokens.userId, userId)).limit(1);
  if (!tokenRow) return { connected: false };

  try {
    const [channels, trend] = await Promise.all([
      channelPerformance(userId),
      conversionTrend(userId),
    ]);
    return { connected: true, channels, trend };
  } catch {
    return { connected: false };
  }
}