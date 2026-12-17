import { computeArtifactQuality, formatReadingTime } from '@/lib/quality';

export function QualityScorecard({
  type,
  payload,
  brandVoiceCheck,
}: {
  type: string;
  payload: unknown;
  brandVoiceCheck?: { bannedPhrasesFound?: string[] } | null;
}) {
  const q = computeArtifactQuality(type, payload, brandVoiceCheck);

  const scoreClass =
    q.score >= 85
      ? 'bg-[var(--pal-success-bg)] text-[var(--pal-success-text)]'
      : q.score >= 70
        ? 'bg-[var(--pal-warn-bg)] text-[var(--pal-warn-text)]'
        : 'bg-[var(--pal-danger-bg)] text-[var(--pal-danger-text)]';

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium min-w-0"
      aria-label={`Quality score ${q.score} of 100`}
    >
      <span className={`inline-flex items-center px-2 py-0.5 rounded font-semibold ${scoreClass}`}>
        Quality {q.score}/100
      </span>
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--pal-neutral-soft)] text-[#334155]">
        {q.wordCount.toLocaleString('en-ZA')} words
      </span>
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--pal-neutral-soft)] text-[#334155]">
        {formatReadingTime(q.readingTimeSec)}
      </span>
      {type === 'research' && (
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--pal-neutral-soft)] text-[#334155]">
          {q.sourceCount} source{q.sourceCount === 1 ? '' : 's'}
        </span>
      )}
      {q.bannedPhraseCount > 0 && (
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--pal-warn-bg)] text-[var(--pal-warn-text)] font-semibold">
          Banned: {q.bannedPhraseCount}
        </span>
      )}
    </div>
  );
}