import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs, artifacts } from '@/lib/db/schema';
import { USER_ID } from '@/lib/auth';

export type SearchBriefResult = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  snippet: string;
};

export type SearchArtifactResult = {
  id: string;
  type: string;
  status: string;
  createdAt: string;
  briefId: string | null;
  briefTitle: string | null;
  title: string;
  snippet: string;
  meta: string;
};

export type SearchResults = {
  query: string;
  briefs: SearchBriefResult[];
  research: SearchArtifactResult[];
  outreach: SearchArtifactResult[];
  content: SearchArtifactResult[];
  total: number;
};

const MAX_QUERY_LENGTH = 120;
const GROUP_LIMIT = 10;

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

function truncate(input: string, max: number): string {
  const clean = (input ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export async function runSearch(rawQuery: string): Promise<SearchResults> {
  const query = rawQuery.trim().slice(0, MAX_QUERY_LENGTH);

  if (!query) {
    return { query, briefs: [], research: [], outreach: [], content: [], total: 0 };
  }

  const pattern = `%${escapeLike(query)}%`;

  const [briefRows, artifactRows] = await Promise.all([
    db
      .select()
      .from(briefs)
      .where(
        and(
          eq(briefs.userId, USER_ID),
          or(
            ilike(briefs.title, pattern),
            sql`${briefs.payload}::text ILIKE ${pattern}`
          )
        )
      )
      .orderBy(desc(briefs.updatedAt))
      .limit(25),
    db
      .select()
      .from(artifacts)
      .where(
        and(
          eq(artifacts.userId, USER_ID),
          sql`${artifacts.payload}::text ILIKE ${pattern}`
        )
      )
      .orderBy(desc(artifacts.createdAt))
      .limit(120),
  ]);

  const referencedBriefIds = Array.from(
    new Set(
      artifactRows
        .map((a) => a.briefId)
        .filter((id): id is string => Boolean(id))
    )
  );

  let titleById = new Map<string, string>();
  if (referencedBriefIds.length > 0) {
    const rows = await db
      .select({ id: briefs.id, title: briefs.title })
      .from(briefs)
      .where(
        and(eq(briefs.userId, USER_ID), inArray(briefs.id, referencedBriefIds))
      );
    titleById = new Map(rows.map((r) => [r.id, r.title]));
  }

  const briefResults: SearchBriefResult[] = briefRows.map((b) => {
    const p = (b.payload ?? {}) as any;
    return {
      id: b.id,
      title: b.title,
      status: b.status,
      updatedAt: b.updatedAt.toISOString(),
      snippet: truncate(
        [p.objective, p.audience, p.kpi].filter(Boolean).join(' · '),
        180
      ),
    };
  });

  const research: SearchArtifactResult[] = [];
  const outreach: SearchArtifactResult[] = [];
  const content: SearchArtifactResult[] = [];

  for (const a of artifactRows) {
    const p = (a.payload ?? {}) as any;
    const base = {
      id: a.id,
      type: a.type,
      status: a.status,
      createdAt: a.createdAt.toISOString(),
      briefId: a.briefId,
      briefTitle: a.briefId ? titleById.get(a.briefId) ?? null : null,
    };

    if (a.type === 'research') {
      research.push({
        ...base,
        title: p.title ?? p.competitor ?? 'Research document',
        snippet: truncate(p.overview ?? p.positioning ?? '', 180),
        meta: p.competitor ? `Competitor: ${p.competitor}` : '',
      });
    } else if (a.type === 'outreach') {
      outreach.push({
        ...base,
        title: p.subject ?? 'Outreach draft',
        snippet: truncate(p.body ?? '', 180),
        meta: p.to ? `To: ${p.to}` : '',
      });
    } else if (a.type === 'condensed_brief') {
      content.push({
        ...base,
        title: base.briefTitle
          ? `Condensed brief — ${base.briefTitle}`
          : 'Condensed brief',
        snippet: truncate(p.summary ?? '', 180),
        meta: 'Condensed brief',
      });
    } else if (a.type === 'recommendation') {
      content.push({
        ...base,
        title: base.briefTitle
          ? `Recommendations — ${base.briefTitle}`
          : 'Recommendations',
        snippet: truncate(p.summary ?? '', 180),
        meta: 'Recommendations',
      });
    } else if (a.type === 'content_pack') {
      const pieces = Array.isArray(p.pieces) ? p.pieces : [];
      const fallback = pieces
        .map((x: any) => x?.body)
        .filter(Boolean)
        .join(' ');
      content.push({
        ...base,
        title: base.briefTitle
          ? `Content pack — ${base.briefTitle}`
          : 'Content pack',
        snippet: truncate(p.summary ?? fallback, 180),
        meta: `${pieces.length} piece${pieces.length === 1 ? '' : 's'}`,
      });
    }
  }

  const total =
    briefResults.length + research.length + outreach.length + content.length;

  return {
    query,
    briefs: briefResults.slice(0, GROUP_LIMIT),
    research: research.slice(0, GROUP_LIMIT),
    outreach: outreach.slice(0, GROUP_LIMIT),
    content: content.slice(0, GROUP_LIMIT),
    total,
  };
}