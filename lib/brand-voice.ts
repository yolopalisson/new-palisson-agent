import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { brandVoice } from '@/lib/db/schema';

export type BrandVoiceProfile = {
  name: string;
  summary: string;
  attributes: string[];
  bannedPhrases: string[];
  proofPoints: string[];
  website: string | null;
  defaultSignature: string | null;
};

export const DEFAULT_BRAND_VOICE: BrandVoiceProfile = {
  name: 'Palisson Tech & Media',
  summary:
    'Palisson Tech & Media is an independent web studio based remotely in South Africa. Every project runs through the studio from first conversation to launch: design, front-end, and the technical foundations underneath. The same team designs it, builds it, and stays on it.',
  attributes: [
    'Plainspoken and direct',
    'Outcome-focused',
    'Calm and confident, never hypey',
    'Honest about scope, timelines, and trade-offs',
    'Practical and specific rather than buzzword-driven',
  ],
  bannedPhrases: [
    'revolutionary',
    'game-changing',
    'world-class',
    'cutting-edge',
    'synergy',
    'guaranteed #1 rankings',
    'instant results',
    'unlimited traffic',
  ],
  proofPoints: [
    'Independent studio running end-to-end from first conversation to launch',
    'Same team handles design, front-end, and technical foundations',
    'Based remotely in South Africa, working with clients without hand-offs',
    'Stays on after launch instead of disappearing at handover',
  ],
  website: process.env.PALISSON_WEBSITE ?? null,
  defaultSignature: process.env.EMAIL_SIGNATURE ?? null,
};

function cleanList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    if (typeof v !== 'string') continue;
    const trimmed = v.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed.slice(0, 160));
  }
  return out.slice(0, 30);
}

export function normalizeBrandVoice(input: Partial<BrandVoiceProfile>): BrandVoiceProfile {
  const envSummary = process.env.BRAND_VOICE?.trim();

  return {
    name: (input.name ?? DEFAULT_BRAND_VOICE.name).trim().slice(0, 100) || DEFAULT_BRAND_VOICE.name,
    summary:
      (input.summary ?? envSummary ?? DEFAULT_BRAND_VOICE.summary).trim().slice(0, 4000) ||
      DEFAULT_BRAND_VOICE.summary,
    attributes:
      input.attributes !== undefined
        ? cleanList(input.attributes)
        : [...DEFAULT_BRAND_VOICE.attributes],
    bannedPhrases:
      input.bannedPhrases !== undefined
        ? cleanList(input.bannedPhrases)
        : [...DEFAULT_BRAND_VOICE.bannedPhrases],
    proofPoints:
      input.proofPoints !== undefined
        ? cleanList(input.proofPoints)
        : [...DEFAULT_BRAND_VOICE.proofPoints],
    website:
      input.website !== undefined
        ? input.website?.trim().slice(0, 300) || null
        : DEFAULT_BRAND_VOICE.website,
    defaultSignature:
      input.defaultSignature !== undefined
        ? input.defaultSignature?.trim().slice(0, 1000) || null
        : DEFAULT_BRAND_VOICE.defaultSignature,
  };
}

export async function getBrandVoice(userId: string): Promise<BrandVoiceProfile> {
  const [row] = await db
    .select()
    .from(brandVoice)
    .where(eq(brandVoice.userId, userId))
    .limit(1);

  if (!row) return normalizeBrandVoice({});

  return normalizeBrandVoice({
    name: row.name,
    summary: row.summary,
    attributes: row.attributes,
    bannedPhrases: row.bannedPhrases,
    proofPoints: row.proofPoints,
    website: row.website,
    defaultSignature: row.defaultSignature,
  });
}

export async function saveBrandVoice(
  userId: string,
  input: Partial<BrandVoiceProfile>
): Promise<BrandVoiceProfile> {
  const profile = normalizeBrandVoice(input);
  const existing = await db
    .select({ userId: brandVoice.userId })
    .from(brandVoice)
    .where(eq(brandVoice.userId, userId))
    .limit(1);

  const values = {
    userId,
    name: profile.name,
    summary: profile.summary,
    attributes: profile.attributes,
    bannedPhrases: profile.bannedPhrases,
    proofPoints: profile.proofPoints,
    website: profile.website,
    defaultSignature: profile.defaultSignature,
    updatedAt: new Date(),
  };

  if (existing.length > 0) {
    await db.update(brandVoice).set(values).where(eq(brandVoice.userId, userId));
  } else {
    await db.insert(brandVoice).values(values);
  }

  return profile;
}

export function formatBrandVoiceForPrompt(profile: BrandVoiceProfile): string {
  const lines: string[] = [
    `Brand: ${profile.name}`,
    `Positioning / summary: ${profile.summary}`,
  ];

  if (profile.attributes.length) {
    lines.push(`Tone attributes: ${profile.attributes.join('; ')}`);
  }
  if (profile.bannedPhrases.length) {
    lines.push(`Avoid / banned phrases (never use these): ${profile.bannedPhrases.join(', ')}`);
  }
  if (profile.proofPoints.length) {
    lines.push(`Grounded proof points: ${profile.proofPoints.join('; ')}`);
  }

  return lines.join('\n');
}

export type BrandVoiceCheckResult = {
  passed: boolean;
  bannedPhrasesFound: string[];
  checkedAt: string;
};

export function extractArtifactText(type: string, payload: unknown): string {
  const p = (payload ?? {}) as any;

  if (type === 'outreach') {
    return [p.subject, p.body].filter(Boolean).join('\n');
  }

  if (type === 'condensed_brief') {
    return [p.summary, ...(Array.isArray(p.keyPoints) ? p.keyPoints : []), p.recommendedFocus]
      .filter(Boolean)
      .join('\n');
  }

  if (type === 'recommendation') {
    const actions = Array.isArray(p.actions)
      ? p.actions.flatMap((a: any) => [a?.title, a?.rationale])
      : [];
    return [p.summary, ...actions].filter(Boolean).join('\n');
  }

  if (type === 'research') {
    const offerings = Array.isArray(p.offerings)
      ? p.offerings.flatMap((o: any) => [o?.name, o?.description])
      : [];
    return [
      p.title,
      p.competitor,
      p.overview,
      p.positioning,
      ...offerings,
      ...(Array.isArray(p.strengths) ? p.strengths : []),
      ...(Array.isArray(p.opportunitiesForPalisson) ? p.opportunitiesForPalisson : []),
      ...(Array.isArray(p.recommendedActions) ? p.recommendedActions : []),
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (type === 'content_pack') {
    const pieces = Array.isArray(p.pieces) ? p.pieces : [];
    return [
      p.summary,
      ...pieces.flatMap((x: any) => [
        x?.title,
        x?.body,
        x?.cta,
        ...(Array.isArray(x?.hashtags) ? x.hashtags : []),
      ]),
    ]
      .filter(Boolean)
      .join('\n');
  }

  return typeof payload === 'string' ? payload : JSON.stringify(payload ?? '');
}

export function checkTextAgainstBrandVoice(
  text: string,
  profile: BrandVoiceProfile
): BrandVoiceCheckResult {
  const lower = text.toLowerCase();
  const found: string[] = [];

  for (const phrase of profile.bannedPhrases) {
    const cleaned = phrase.trim();
    if (!cleaned) continue;
    const needle = cleaned.toLowerCase();
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isWord = /^[a-z0-9]+$/i.test(needle);
    const re = isWord ? new RegExp(`\\b${escaped}\\b`, 'i') : new RegExp(escaped, 'i');
    if (re.test(lower)) found.push(cleaned);
  }

  const unique = Array.from(new Set(found));
  return {
    passed: unique.length === 0,
    bannedPhrasesFound: unique,
    checkedAt: new Date().toISOString(),
  };
}

export function enrichArtifactWithBrandCheck<T extends { type: string; payload: unknown }>(
  artifact: T,
  profile: BrandVoiceProfile
): T & { brandVoiceCheck: BrandVoiceCheckResult } {
  const text = extractArtifactText(artifact.type, artifact.payload);
  return {
    ...artifact,
    brandVoiceCheck: checkTextAgainstBrandVoice(text, profile),
  };
}