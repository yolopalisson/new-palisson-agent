import { ga4 } from './client';

export type ChannelRow = {
  channel: string;
  sessions: number;
  conversions: number;
  engagementRate: number;
};

export async function channelPerformance(userId: string): Promise<ChannelRow[]> {
  const response = await ga4(userId, 'runReport', {
    dateRanges: [{ startDate: '28daysAgo', endDate: 'today' }],
    dimensions: [{ name: 'sessionDefaultChannelGroup' }],
    metrics: [{ name: 'sessions' }, { name: 'conversions' }, { name: 'engagementRate' }],
    orderBys: [{ metric: { metricName: 'conversions' }, desc: true }],
    limit: 10,
  });
  return (response.rows ?? []).map((r: any) => ({
    channel: r.dimensionValues?.[0]?.value ?? '',
    sessions: Number(r.metricValues?.[0]?.value ?? 0),
    conversions: Number(r.metricValues?.[1]?.value ?? 0),
    engagementRate: Number(r.metricValues?.[2]?.value ?? 0),
  }));
}

export type TrendRow = { date: string; sessions: number; conversions: number };

export async function conversionTrend(userId: string): Promise<TrendRow[]> {
  const response = await ga4(userId, 'runReport', {
    dateRanges: [{ startDate: '28daysAgo', endDate: 'today' }],
    dimensions: [{ name: 'date' }],
    metrics: [{ name: 'sessions' }, { name: 'conversions' }],
    orderBys: [{ dimension: { dimensionName: 'date' } }],
  });
  return (response.rows ?? []).map((r: any) => ({
    date: r.dimensionValues?.[0]?.value ?? '',
    sessions: Number(r.metricValues?.[0]?.value ?? 0),
    conversions: Number(r.metricValues?.[1]?.value ?? 0),
  }));
}