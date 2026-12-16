import { BetaAnalyticsDataClient } from '@google-analytics/data';
import { OAuth2Client } from 'google-auth-library';
import { getValidAccessToken } from '@/lib/db/tokens';

const ALLOWED = new Set(['runReport', 'runRealtimeReport'] as const);
type AllowedMethod = 'runReport' | 'runRealtimeReport';

const PROPERTY_ID = process.env.GA4_PROPERTY_ID ?? '';

export async function ga4<T extends AllowedMethod>(
  userId: string,
  method: T,
  args: Record<string, unknown>,
): Promise<any> {
  if (!ALLOWED.has(method)) throw new Error(`GA4 method "${method}" is not on the allowlist`);
  if (!PROPERTY_ID) throw new Error('GA4_PROPERTY_ID is not set');

  const accessToken = await getValidAccessToken(userId);

  // OAuth2Client is an AuthClient; pass it via `authClient`, not `auth`.
  const authClient = new OAuth2Client();
  authClient.setCredentials({ access_token: accessToken });

  const client = new BetaAnalyticsDataClient({ authClient: authClient as any });
  const request = { property: `properties/${PROPERTY_ID}`, ...args };
  const [response] = await (client[method] as any)(request);
  return response;
}