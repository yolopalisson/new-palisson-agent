export function getBaseUrl(): string {
  const raw = process.env.APP_BASE_URL ?? process.env.NEXT_PUBLIC_BASE_URL;

  if (raw) return raw.replace(/\/$/, '');

  if (process.env.NODE_ENV !== 'production') {
    return 'http://localhost:3000';
  }

  throw new Error(
    'APP_BASE_URL is not set. Add it to Vercel Environment Variables (Production) and redeploy.'
  );
}