import { computeBriefCompleteness } from '@/lib/quality';

export function BriefCompletenessBadge({
  brief,
  showMissing = false,
}: {
  brief: { title?: string | null; payload?: any };
  showMissing?: boolean;
}) {
  const c = computeBriefCompleteness(brief);

  const styles =
    c.label === 'strong'
      ? 'bg-[var(--pal-success-bg)] text-[var(--pal-success-text)]'
      : c.label === 'good'
        ? 'bg-[var(--pal-warn-bg)] text-[var(--pal-warn-text)]'
        : 'bg-[var(--pal-danger-bg)] text-[var(--pal-danger-text)]';

  const title =
    showMissing && c.missing.length > 0
      ? `Missing: ${c.missing.join(', ')}`
      : undefined;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${styles}`}
      title={title}
      aria-label={`Brief completeness ${c.score} of 100`}
    >
      Brief {c.score}/100
    </span>
  );
}