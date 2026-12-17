import { AlertTriangle, CheckCircle2 } from 'lucide-react';

type Props = {
  check?: {
    passed: boolean;
    bannedPhrasesFound: string[];
  } | null;
};

export function BrandVoiceBadge({ check }: Props) {
  if (!check) return null;

  if (check.passed) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-[var(--pal-success-bg)] text-[var(--pal-success-text)]"
        title="No banned phrases detected against the saved brand voice profile."
      >
        <CheckCircle2 aria-hidden="true" className="w-3 h-3" />
        Voice OK
      </span>
    );
  }

  const phrases = check.bannedPhrasesFound;
  const label =
    phrases.length <= 2
      ? phrases.join(', ')
      : `${phrases.slice(0, 2).join(', ')} +${phrases.length - 2} more`;

  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-[var(--pal-warn-bg)] text-[var(--pal-warn-text)]"
      title={`Banned phrase${phrases.length === 1 ? '' : 's'} found: ${phrases.join(', ')}`}
    >
      <AlertTriangle aria-hidden="true" className="w-3 h-3" />
      Banned phrase: {label}
    </span>
  );
}