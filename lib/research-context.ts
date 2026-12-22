import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { artifacts } from '@/lib/db/schema';

export type AcceptedResearchSlice = {
  id: string;
  competitor: string | null;
  title: string | null;
  overview: string | null;
  positioning: string | null;
  opportunities: string[];
  recommendedActions: string[];
  sourceCount: number;
  createdAt: string;
};

function clampText(value: unknown, max = 700): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1).trimEnd()}…` : trimmed;
}

function clampList(value: unknown, maxItems = 4, maxChars = 220): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, maxItems)
    .map((x) => {
      const t = x.trim();
      return t.length > maxChars ? `${t.slice(0, maxChars - 1).trimEnd()}…` : t;
    });
}

export async function getAcceptedResearchForBrief(
  briefId: string,
  userId: string,
  limit = 2
): Promise<AcceptedResearchSlice[]> {
  const rows = await db
    .select()
    .from(artifacts)
    .where(
      and(
        eq(artifacts.briefId, briefId),
        eq(artifacts.userId, userId),
        eq(artifacts.type, 'research'),
        eq(artifacts.status, 'approved')
      )
    )
    .orderBy(desc(artifacts.createdAt))
    .limit(limit);

  return rows.map((row) => {
    const p = (row.payload ?? {}) as any;
    return {
      id: row.id,
      competitor: typeof p.competitor === 'string' ? p.competitor : null,
      title: typeof p.title === 'string' ? p.title : null,
      overview: clampText(p.overview),
      positioning: clampText(p.positioning),
      opportunities: clampList(p.opportunitiesForPalisson),
      recommendedActions: clampList(p.recommendedActions, 3),
      sourceCount: Array.isArray(p.sources) ? p.sources.length : 0,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export function formatResearchContextForPrompt(items: AcceptedResearchSlice[]): string {
  if (!items || items.length === 0) return '';

  const lines: string[] = ['Accepted competitor research linked to this brief:'];
  items.forEach((r, idx) => {
    lines.push(`${idx + 1}. ${r.competitor ?? r.title ?? 'Research document'}`);
    if (r.overview) lines.push(`   Overview: ${r.overview}`);
    if (r.positioning) lines.push(`   Positioning: ${r.positioning}`);
    if (r.opportunities.length) {
      lines.push(`   Opportunities for Palisson: ${r.opportunities.join('; ')}`);
    }
    if (r.recommendedActions.length) {
      lines.push(`   Recommended actions: ${r.recommendedActions.join('; ')}`);
    }
  });

  return lines.join('\n');
}