export const CONTENT_CHANNEL_IDS = [
  'linkedin',
  'email_newsletter',
  'landing_page',
  'social_short',
  'seo_meta',
] as const;

export type ContentChannel = (typeof CONTENT_CHANNEL_IDS)[number];

export const CONTENT_CHANNEL_LABELS: Record<ContentChannel, string> = {
  linkedin: 'LinkedIn post',
  email_newsletter: 'Email newsletter',
  landing_page: 'Landing page copy',
  social_short: 'Short social post',
  seo_meta: 'SEO meta description',
};

export function isContentChannel(value: unknown): value is ContentChannel {
  return (
    typeof value === 'string' &&
    (CONTENT_CHANNEL_IDS as readonly string[]).includes(value)
  );
}