export function sanitizeFilename(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || 'research-document';
}

export function isSafeHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function outreachToText(payload: {
  to?: string;
  cc?: string[] | string | null;
  subject?: string;
  body?: string;
}): string {
  const parts: string[] = [];
  if (payload.to) parts.push(`To: ${payload.to}`);

  const cc = Array.isArray(payload.cc)
    ? payload.cc.filter(Boolean)
    : typeof payload.cc === 'string' && payload.cc.trim()
      ? [payload.cc.trim()]
      : [];
  if (cc.length) parts.push(`Cc: ${cc.join(', ')}`);

  if (payload.subject) parts.push(`Subject: ${payload.subject}`);
  if (payload.body) parts.push('', payload.body);

  return parts.join('\n').trim();
}

export function condensedBriefToText(payload: {
  summary?: string;
  keyPoints?: string[];
  kpis?: string[];
  constraints?: string[];
  recommendedFocus?: string;
}): string {
  const lines: string[] = [];
  if (payload.summary) lines.push(payload.summary, '');
  if (payload.keyPoints?.length) {
    lines.push('Key points:');
    for (const p of payload.keyPoints) lines.push(`- ${p}`);
    lines.push('');
  }
  if (payload.kpis?.length) {
    lines.push('KPIs:');
    for (const k of payload.kpis) lines.push(`- ${k}`);
    lines.push('');
  }
  if (payload.constraints?.length) {
    lines.push('Constraints:');
    for (const c of payload.constraints) lines.push(`- ${c}`);
    lines.push('');
  }
  if (payload.recommendedFocus) lines.push(`Recommended focus: ${payload.recommendedFocus}`);
  return lines.join('\n').trim();
}

export function researchToMarkdown(payload: {
  title?: string;
  competitor?: string;
  overview?: string;
  positioning?: string;
  offerings?: { name: string; description: string }[];
  strengths?: string[];
  opportunitiesForPalisson?: string[];
  recommendedActions?: string[];
  sources?: { title: string; url: string }[];
  searchMeta?: {
    totalQueries: number;
    succeeded: number;
    failed: number;
    failedQueries?: { query: string; error: string }[];
  };
}): string {
  const lines: string[] = [];

  const title =
    payload.title ||
    (payload.competitor ? `Competitor Research: ${payload.competitor}` : 'Competitor Research');
  lines.push(`# ${title}`, '');

  if (payload.searchMeta && payload.searchMeta.failed > 0) {
    lines.push(
      `> Note: ${payload.searchMeta.failed} of ${payload.searchMeta.totalQueries} search queries failed; this document may be incomplete.`,
      ''
    );
  }

  if (payload.overview) lines.push('## Overview', '', payload.overview, '');
  if (payload.positioning) lines.push('## Positioning', '', payload.positioning, '');

  if (payload.offerings?.length) {
    lines.push('## Offerings', '');
    for (const o of payload.offerings) lines.push(`- **${o.name}:** ${o.description}`);
    lines.push('');
  }

  if (payload.strengths?.length) {
    lines.push('## Strengths', '');
    for (const s of payload.strengths) lines.push(`- ${s}`);
    lines.push('');
  }

  if (payload.opportunitiesForPalisson?.length) {
    lines.push('## Opportunities for Palisson Tech & Media', '');
    for (const o of payload.opportunitiesForPalisson) lines.push(`- ${o}`);
    lines.push('');
  }

  if (payload.recommendedActions?.length) {
    lines.push('## Recommended Actions', '');
    for (const a of payload.recommendedActions) lines.push(`- ${a}`);
    lines.push('');
  }

  if (payload.sources?.length) {
    lines.push('## Sources', '');
    payload.sources
      .filter((s) => isSafeHttpUrl(s.url))
      .forEach((s, i) => {
        lines.push(`${i + 1}. [${s.title || s.url}](${s.url})`);
      });
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/markdown;charset=utf-8'
) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}