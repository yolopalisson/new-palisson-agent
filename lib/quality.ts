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