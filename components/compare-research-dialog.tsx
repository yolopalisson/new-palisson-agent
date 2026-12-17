'use client';

import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { GitCompareArrows, X } from 'lucide-react';

type ResearchArtifact = {
  id: string;
  createdAt: string;
  status: string;
  payload: {
    title?: string;
    competitor?: string;
    overview?: string;
    positioning?: string;
    offerings?: { name: string; description: string }[];
    strengths?: string[];
    opportunitiesForPalisson?: string[];
    recommendedActions?: string[];
    sources?: { title: string; url: string }[];
  };
};

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === 'approved'
      ? 'pal-badge-approved'
      : status === 'rejected'
        ? 'pal-badge-rejected'
        : 'pal-badge-draft';
  return (
    <span className={`text-xs uppercase tracking-wide px-2 py-0.5 rounded font-semibold ${styles}`}>
      {status}
    </span>
  );
}

function VariantColumn({
  label,
  variant,
}: {
  label: string;
  variant: ResearchArtifact;
}) {
  const p = variant.payload ?? {};
  const docTitle = p.title ?? p.competitor ?? 'Research document';

  return (
    <div className="pal-card-muted p-4 space-y-3 min-w-0">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-semibold uppercase tracking-wide pal-muted">
          {label}
        </span>
        <StatusBadge status={variant.status} />
      </div>

      <div className="min-w-0">
        <h3 className="text-base font-semibold text-[var(--pal-ink)] break-words">
          {docTitle}
        </h3>
        <p className="text-xs pal-muted mt-0.5">
          {new Date(variant.createdAt).toLocaleString()}
        </p>
      </div>

      {p.overview && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">
            Overview
          </h4>
          <p className="text-sm text-[var(--pal-ink)] mt-1 leading-relaxed break-words">
            {p.overview}
          </p>
        </div>
      )}

      {p.positioning && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">
            Positioning
          </h4>
          <p className="text-sm text-[var(--pal-ink)] mt-1 leading-relaxed break-words">
            {p.positioning}
          </p>
        </div>
      )}

      {p.opportunitiesForPalisson && p.opportunitiesForPalisson.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">
            Opportunities
          </h4>
          <ul className="list-disc pl-5 text-sm mt-1 space-y-1 text-[var(--pal-ink)]">
            {p.opportunitiesForPalisson.map((o, i) => (
              <li key={i} className="break-words">
                {o}
              </li>
            ))}
          </ul>
        </div>
      )}

      {p.recommendedActions && p.recommendedActions.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">
            Recommended actions
          </h4>
          <ul className="list-disc pl-5 text-sm mt-1 space-y-1 text-[var(--pal-ink)]">
            {p.recommendedActions.map((o, i) => (
              <li key={i} className="break-words">
                {o}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="text-xs pal-muted">
        {p.sources?.length ?? 0} source{(p.sources?.length ?? 0) === 1 ? '' : 's'}
      </div>
    </div>
  );
}

export function CompareResearchDialog({
  variants,
  initialId,
}: {
  variants: ResearchArtifact[];
  initialId: string;
}) {
  const [open, setOpen] = useState(false);
  const [aId, setAId] = useState(initialId);
  const [bId, setBId] = useState('');

  useEffect(() => {
    if (!open) return;
    setAId(initialId);
    const other = variants.find((v) => v.id !== initialId);
    setBId(other?.id ?? initialId);
  }, [open, initialId, variants]);

  if (variants.length < 2) return null;

  const a = variants.find((v) => v.id === aId) ?? variants[0];
  const b =
    variants.find((v) => v.id === bId) ??
    variants.find((v) => v.id !== a.id) ??
    variants[0];

  function optionLabel(v: ResearchArtifact) {
    const title = v.payload?.title ?? v.payload?.competitor ?? 'Research document';
    const date = new Date(v.createdAt).toLocaleDateString('en-ZA', {
      day: 'numeric',
      month: 'short',
    });
    return `${date} · ${v.status} · ${title}`.slice(0, 90);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
        >
          <GitCompareArrows className="w-3.5 h-3.5" aria-hidden="true" />
          Compare
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby="compare-research-description"
          className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-5xl max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 p-4 sm:p-6 space-y-4 border border-[var(--pal-border)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
                Compare research variants
              </Dialog.Title>
              <Dialog.Description
                id="compare-research-description"
                className="text-sm pal-muted mt-1"
              >
                Compare two generated variants for the same competitor.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close comparison"
                className="inline-flex items-center justify-center min-h-9 min-w-9 rounded-lg hover:bg-[var(--pal-neutral-soft)] pal-focus"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="compare-a"
                className="block text-xs font-semibold uppercase tracking-wide pal-muted mb-1"
              >
                Variant A
              </label>
              <select
                id="compare-a"
                value={aId}
                onChange={(e) => setAId(e.target.value)}
                className="pal-input"
              >
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {optionLabel(v)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="compare-b"
                className="block text-xs font-semibold uppercase tracking-wide pal-muted mb-1"
              >
                Variant B
              </label>
              <select
                id="compare-b"
                value={bId}
                onChange={(e) => setBId(e.target.value)}
                className="pal-input"
              >
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {optionLabel(v)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
            <VariantColumn label="Variant A" variant={a} />
            <VariantColumn label="Variant B" variant={b} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}