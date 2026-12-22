export type ArtifactQuality = {
  score: number;
  wordCount: number;
  readingTimeSec: number;
  sourceCount: number;
  bannedPhraseCount: number;
  notes: string[];
};

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return (trimmed.match(/\S+/g) ?? []).length;
}

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function computeArtifactQuality(
  type: string,
  payload: any,
  brandVoiceCheck?: { bannedPhrasesFound?: string[] } | null
): ArtifactQuality {
  const p = payload ?? {};
  const bannedPhraseCount = brandVoiceCheck?.bannedPhrasesFound?.length ?? 0;
  const notes: string[] = [];
  let score = 100;
  let text = '';
  let sourceCount = 0;

  if (type === 'outreach') {
    const subject = typeof p.subject === 'string' ? p.subject : '';
    const body = typeof p.body === 'string' ? p.body : '';
    text = [subject, body].join('\n');
    const words = countWords(text);
    const readingTimeSec = Math.max(10, Math.round((words / 200) * 60));

    score -= bannedPhraseCount * 15;
    if (bannedPhraseCount > 0) {
      notes.push(`${bannedPhraseCount} banned phrase${bannedPhraseCount === 1 ? '' : 's'}`);
    }
    if (!p.rationale || !String(p.rationale).trim()) {
      score -= 10;
      notes.push('Missing rationale');
    }
    if (subject.length > 70) {
      score -= 5;
      notes.push('Subject over 70 chars');
    }
    if (words < 30) {
      score -= 10;
      notes.push('Very short email');
    } else if (words > 350) {
      score -= 5;
      notes.push('Long email');
    }

    return {
      score: clampScore(score),
      wordCount: words,
      readingTimeSec,
      sourceCount: 0,
      bannedPhraseCount,
      notes,
    };
  }

  if (type === 'condensed_brief') {
    const summary = typeof p.summary === 'string' ? p.summary : '';
    const keyPoints = Array.isArray(p.keyPoints) ? p.keyPoints : [];
    const focus = typeof p.recommendedFocus === 'string' ? p.recommendedFocus : '';
    text = [summary, ...keyPoints, focus].join('\n');
    const words = countWords(text);
    const readingTimeSec = Math.max(10, Math.round((words / 200) * 60));

    score -= bannedPhraseCount * 15;
    if (!summary.trim()) {
      score -= 20;
      notes.push('Missing summary');
    }
    if (keyPoints.length < 3) {
      score -= 10;
      notes.push('Fewer than 3 key points');
    }
    if (!focus.trim()) {
      score -= 10;
      notes.push('Missing recommended focus');
    }

    return {
      score: clampScore(score),
      wordCount: words,
      readingTimeSec,
      sourceCount: 0,
      bannedPhraseCount,
      notes,
    };
  }

  if (type === 'recommendation') {
    const summary = typeof p.summary === 'string' ? p.summary : '';
    const actions = Array.isArray(p.actions) ? p.actions : [];
    text = [
      summary,
      ...actions.flatMap((a: any) => [a?.title ?? '', a?.rationale ?? '']),
    ].join('\n');
    const words = countWords(text);
    const readingTimeSec = Math.max(10, Math.round((words / 200) * 60));

    score -= bannedPhraseCount * 15;
    if (!summary.trim()) {
      score -= 15;
      notes.push('Missing summary');
    }
    if (actions.length === 0) {
      score -= 25;
      notes.push('No actions');
    } else if (actions.length > 6) {
      score -= 5;
      notes.push('More than 6 actions');
    }

    return {
      score: clampScore(score),
      wordCount: words,
      readingTimeSec,
      sourceCount: 0,
      bannedPhraseCount,
      notes,
    };
  }

  if (type === 'research') {
    const offerings = Array.isArray(p.offerings) ? p.offerings : [];
    const strengths = Array.isArray(p.strengths) ? p.strengths : [];
    const opportunities = Array.isArray(p.opportunitiesForPalisson)
      ? p.opportunitiesForPalisson
      : [];
    const actions = Array.isArray(p.recommendedActions) ? p.recommendedActions : [];
    const sources = Array.isArray(p.sources) ? p.sources : [];
    sourceCount = sources.length;

    text = [
      p.title ?? '',
      p.competitor ?? '',
      p.overview ?? '',
      p.positioning ?? '',
      ...offerings.flatMap((o: any) => [o?.name ?? '', o?.description ?? '']),
      ...strengths,
      ...opportunities,
      ...actions,
      ...sources.map((s: any) => s?.title ?? ''),
    ].join('\n');
    const words = countWords(text);
    const readingTimeSec = Math.max(10, Math.round((words / 200) * 60));

    score -= bannedPhraseCount * 15;
    if (bannedPhraseCount > 0) {
      notes.push(`${bannedPhraseCount} banned phrase${bannedPhraseCount === 1 ? '' : 's'}`);
    }
    if (!p.overview || !String(p.overview).trim()) {
      score -= 10;
      notes.push('Missing overview');
    }
    if (!p.positioning || !String(p.positioning).trim()) {
      score -= 10;
      notes.push('Missing positioning');
    }
    if (opportunities.length === 0) {
      score -= 15;
      notes.push('No opportunities');
    }
    if (actions.length === 0) {
      score -= 15;
      notes.push('No recommended actions');
    }
    if (sourceCount < 3) {
      score -= (3 - sourceCount) * 10;
      notes.push(`Only ${sourceCount} source${sourceCount === 1 ? '' : 's'}`);
    }
    if (p.searchMeta && typeof p.searchMeta.failed === 'number' && p.searchMeta.failed > 0) {
      score -= 10;
      notes.push('Partial search results');
    }

    return {
      score: clampScore(score),
      wordCount: words,
      readingTimeSec,
      sourceCount,
      bannedPhraseCount,
      notes,
    };
  }

  if (type === 'content_pack') {
    const pieces = Array.isArray(p.pieces) ? p.pieces : [];
    text = [
      p.summary ?? '',
      ...pieces.flatMap((x: any) => [
        x?.title ?? '',
        x?.body ?? '',
        x?.cta ?? '',
        ...(Array.isArray(x?.hashtags) ? x.hashtags : []),
      ]),
    ].join('\n');
    const words = countWords(text);
    const readingTimeSec = Math.max(10, Math.round((words / 200) * 60));

    score -= bannedPhraseCount * 15;
    if (bannedPhraseCount > 0) {
      notes.push(`${bannedPhraseCount} banned phrase${bannedPhraseCount === 1 ? '' : 's'}`);
    }
    if (!p.summary || !String(p.summary).trim()) {
      score -= 5;
      notes.push('Missing summary');
    }
    if (pieces.length === 0) {
      score -= 25;
      notes.push('No content pieces');
    }
    const emptyBodies = pieces.filter((x: any) => !String(x?.body ?? '').trim()).length;
    if (emptyBodies > 0) {
      score -= emptyBodies * 15;
      notes.push(`${emptyBodies} empty piece${emptyBodies === 1 ? '' : 's'}`);
    }

    return {
      score: clampScore(score),
      wordCount: words,
      readingTimeSec,
      sourceCount: 0,
      bannedPhraseCount,
      notes,
    };
  }

  const words = countWords(text || JSON.stringify(p ?? ''));
  return {
    score: clampScore(100 - bannedPhraseCount * 15),
    wordCount: words,
    readingTimeSec: Math.max(10, Math.round((words / 200) * 60)),
    sourceCount,
    bannedPhraseCount,
    notes,
  };
}

export function formatReadingTime(sec: number): string {
  if (sec < 60) return `${sec}s read`;
  return `${Math.max(1, Math.round(sec / 60))} min read`;
}

/* ------------------------------------------------------------------ */
/* Brief completeness                                                  */
/* ------------------------------------------------------------------ */

export type BriefCompleteness = {
  score: number;
  label: 'strong' | 'good' | 'thin';
  missing: string[];
};

export function computeBriefCompleteness(brief: {
  title?: string | null;
  payload?: any;
}): BriefCompleteness {
  const p = brief?.payload ?? {};
  const title = (brief?.title ?? p.title ?? '').toString().trim();

  const hasText = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;
  const listLen = (v: unknown): number =>
    Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).length : 0;

  const checks: { label: string; weight: number; ok: boolean }[] = [
    { label: 'Title', weight: 5, ok: title.length > 0 },
    { label: 'Summary', weight: 5, ok: hasText(p.summary) },
    { label: 'Objective', weight: 10, ok: hasText(p.objective) },
    { label: 'Audience', weight: 10, ok: hasText(p.audience) },
    { label: 'Core message', weight: 8, ok: hasText(p.coreMessage) },
    { label: 'Call to action', weight: 8, ok: hasText(p.callToAction) },
    { label: 'Channels', weight: 8, ok: listLen(p.channels) > 0 },
    { label: 'KPI', weight: 10, ok: hasText(p.kpi) },
    { label: 'Constraints', weight: 6, ok: listLen(p.constraints) > 0 },
    { label: 'Deadline', weight: 4, ok: hasText(p.deadline) },
    { label: 'Audience pain points', weight: 6, ok: listLen(p.audiencePainPoints) >= 2 },
    { label: 'Key messages', weight: 6, ok: listLen(p.keyMessages) >= 3 },
    { label: 'Differentiators', weight: 4, ok: listLen(p.differentiators) >= 1 },
    { label: 'Success metrics', weight: 4, ok: listLen(p.successMetrics) >= 1 },
    { label: 'First steps', weight: 6, ok: listLen(p.firstSteps) >= 3 },
  ];

  let score = 0;
  const missing: string[] = [];

  for (const c of checks) {
    if (c.ok) score += c.weight;
    else missing.push(c.label);
  }

  if (listLen(p.openQuestions) > 0) {
    score = Math.min(score, 90);
  }

  const label: BriefCompleteness['label'] =
    score >= 85 ? 'strong' : score >= 60 ? 'good' : 'thin';

  return { score, label, missing };
}