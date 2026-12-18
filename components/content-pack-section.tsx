'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { CopyButton } from '@/components/copy-button';
import { BrandVoiceBadge } from '@/components/brand-voice-badge';
import { QualityScorecard } from '@/components/quality-scorecard';
import { StatusLive } from '@/components/status-live';
import {
  CONTENT_CHANNEL_IDS,
  CONTENT_CHANNEL_LABELS,
  type ContentChannel,
} from '@/lib/content-channels';

type ContentPiece = {
  channel: ContentChannel;
  title?: string;
  body?: string;
  hashtags?: string[];
  cta?: string | null;
  notes?: string | null;
};

type ContentPack = {
  id: string;
  createdAt: string;
  status: string;
  brandVoiceCheck?: {
    passed: boolean;
    bannedPhrasesFound: string[];
    checkedAt: string;
  };
  payload: {
    summary?: string;
    channels?: ContentChannel[];
    pieces?: ContentPiece[];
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

function channelLabel(channel?: string): string {
  if (channel && channel in CONTENT_CHANNEL_LABELS) {
    return CONTENT_CHANNEL_LABELS[channel as ContentChannel];
  }
  return channel || 'Channel';
}

function pieceToText(piece: ContentPiece): string {
  const lines: string[] = [];
  if (piece.title) lines.push(piece.title);
  if (piece.body) lines.push('', piece.body);
  if (piece.hashtags && piece.hashtags.length > 0) {
    lines.push('', piece.hashtags.join(' '));
  }
  if (piece.cta) lines.push('', `CTA: ${piece.cta}`);
  if (piece.notes) lines.push(`Note: ${piece.notes}`);
  return lines.join('\n').trim();
}

function packToText(payload: ContentPack['payload']): string {
  const lines: string[] = [];
  if (payload.summary) lines.push(payload.summary, '');
  for (const piece of payload.pieces ?? []) {
    lines.push(`## ${channelLabel(piece.channel)}${piece.title ? ` — ${piece.title}` : ''}`);
    if (piece.body) lines.push('', piece.body);
    if (piece.hashtags && piece.hashtags.length > 0) lines.push('', piece.hashtags.join(' '));
    if (piece.cta) lines.push('', `CTA: ${piece.cta}`);
    if (piece.notes) lines.push(`Note: ${piece.notes}`);
    lines.push('');
  }
  return lines.join('\n').trim();
}

export function ContentPackSection({
  briefId,
  packs,
  onReload,
  disabled = false,
}: {
  briefId: string;
  packs: ContentPack[];
  onReload: () => void | Promise<void>;
  disabled?: boolean;
}) {
  const [selected, setSelected] = useState<ContentChannel[]>([...CONTENT_CHANNEL_IDS]);
  const [generating, setGenerating] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  function toggleChannel(id: ContentChannel) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  }

  async function onGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (selected.length === 0) {
      setError('Select at least one channel.');
      setStatus('Select at least one channel.');
      return;
    }

    setGenerating(true);
    setStatus('Generating multi-channel content…');

    const res = await fetch('/api/agents/content', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ briefId, channels: selected }),
    });

    setGenerating(false);

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Content generation failed');
      setStatus('Content generation failed');
      return;
    }

    await onReload();
    setStatus('Content pack generated.');
  }

  async function reviewVariant(artifactId: string, action: 'accept' | 'reject') {
    setError(null);
    setStatus(action === 'accept' ? 'Accepting content variant…' : 'Rejecting content variant…');
    setActingId(artifactId);

    const res = await fetch(`/api/artifacts/${artifactId}/${action}`, { method: 'POST' });
    setActingId(null);

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? `Failed to ${action} variant`);
      setStatus(`Failed to ${action} variant`);
      return;
    }

    await onReload();
    setStatus(
      action === 'accept'
        ? 'Content variant accepted. Other packs for this brief were removed.'
        : 'Content variant rejected.'
    );
  }

  return (
    <section aria-labelledby="content-pack-heading" className="space-y-4">
      <StatusLive message={status} />

      <h2 id="content-pack-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
        Multi-channel content
      </h2>

      <form
        onSubmit={onGenerate}
        aria-busy={generating}
        className="pal-card p-5 sm:p-6 space-y-4"
      >
        <div>
          <p className="text-sm font-medium text-[var(--pal-ink)]">Channels</p>
          <p className="text-xs pal-muted mt-0.5">
            Pick the formats to generate from this brief and the saved brand voice.
          </p>
        </div>

        <fieldset className="space-y-2">
          <legend className="sr-only">Select content channels</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CONTENT_CHANNEL_IDS.map((id) => {
              const checked = selected.includes(id);
              return (
                <label
                  key={id}
                  className={`flex items-center gap-2.5 min-h-10 px-3 py-2 rounded-lg border cursor-pointer transition-colors pal-focus ${
                    checked
                      ? 'border-[var(--pal-brand)] bg-[var(--pal-brand-soft)] text-[var(--pal-brand-ink)]'
                      : 'border-[var(--pal-border-strong)] bg-[var(--pal-surface)] text-[var(--pal-ink)] hover:bg-[var(--pal-neutral-soft)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleChannel(id)}
                    className="w-4 h-4 accent-[var(--pal-brand)] shrink-0"
                  />
                  <span className="text-sm font-medium">{CONTENT_CHANNEL_LABELS[id]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {error && (
          <p
            role="alert"
            className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={generating || disabled}
          className="pal-btn-primary pal-focus w-full sm:w-auto"
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Generating…
            </>
          ) : (
            'Generate content'
          )}
        </button>
      </form>

      {packs.length === 0 ? (
        <div className="pal-card p-5">
          <p className="text-sm pal-muted">
            No content packs yet. Choose channels above and click “Generate content”.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {packs.map((pack) => {
            const p = pack.payload ?? {};
            const pieces = Array.isArray(p.pieces) ? p.pieces : [];
            const isDraft = pack.status === 'draft';
            const copyAll = packToText(p);
            const cellCount = (isDraft ? 2 : 0) + 1;
            const copyFull = cellCount % 2 === 1;

            return (
              <motion.article
                key={pack.id}
                layout
                id={`artifact-${pack.id}`}
                tabIndex={-1}
                aria-label={`Content pack variant, status ${pack.status}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
                className={`rounded-xl p-4 sm:p-5 space-y-4 border focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pal-ring)] ${
                  pack.status === 'rejected' ? 'pal-card-muted' : 'pal-card'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={pack.status} />
                    <BrandVoiceBadge check={pack.brandVoiceCheck} />
                    <span className="text-xs pal-muted">
                      {new Date(pack.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-wrap sm:items-center sm:w-auto">
                    {isDraft && (
                      <>
                        <button
                          type="button"
                          onClick={() => reviewVariant(pack.id, 'accept')}
                          disabled={actingId === pack.id}
                          className="pal-btn-compact pal-btn-primary pal-focus w-full sm:w-auto"
                        >
                          {actingId === pack.id ? 'Working…' : 'Accept variant'}
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewVariant(pack.id, 'reject')}
                          disabled={actingId === pack.id}
                          className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    <div className={copyFull ? 'col-span-2 sm:contents' : 'sm:contents'}>
                      <CopyButton
                        text={copyAll}
                        label="Copy pack"
                        copiedLabel="Copied pack"
                        fullWidth
                      />
                    </div>
                  </div>
                </div>

                <QualityScorecard
                  type="content_pack"
                  payload={p}
                  brandVoiceCheck={pack.brandVoiceCheck}
                />

                {p.summary && <p className="text-sm text-[var(--pal-ink)]">{p.summary}</p>}

                <div className="space-y-3">
                  {pieces.map((piece, idx) => (
                    <article
                      key={idx}
                      className="pal-card-muted p-4 space-y-2 min-w-0"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="text-xs font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-[var(--pal-neutral-soft)] text-[#334155]">
                            {channelLabel(piece.channel)}
                          </span>
                          {piece.title && (
                            <h3 className="text-sm font-semibold text-[var(--pal-ink)] break-words">
                              {piece.title}
                            </h3>
                          )}
                        </div>
                        <div className="w-full sm:w-auto">
                          <CopyButton
                            text={pieceToText(piece)}
                            label="Copy"
                            copiedLabel="Copied"
                            fullWidth
                          />
                        </div>
                      </div>

                      {piece.body && (
                        <pre className="text-sm whitespace-pre-wrap break-words font-sans text-[var(--pal-ink)] bg-[var(--pal-paper)] border border-[var(--pal-border)] rounded-lg p-3.5">
                          {piece.body}
                        </pre>
                      )}

                      {piece.hashtags && piece.hashtags.length > 0 && (
                        <p className="text-xs pal-muted break-words">
                          {piece.hashtags.join(' ')}
                        </p>
                      )}

                      {piece.cta && (
                        <p className="text-sm text-[var(--pal-ink)]">
                          <span className="pal-muted font-medium">CTA:</span> {piece.cta}
                        </p>
                      )}

                      {piece.notes && (
                        <p className="text-xs pal-muted">Note: {piece.notes}</p>
                      )}
                    </article>
                  ))}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </section>
  );
}