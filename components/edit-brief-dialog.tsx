'use client';

import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, Pencil } from 'lucide-react';
import { StatusLive } from '@/components/status-live';

export function EditBriefDialog({
  brief,
  onSaved,
  disabled = false,
}: {
  brief: { id: string; title: string; payload: any };
  onSaved: () => void | Promise<void>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [audience, setAudience] = useState('');
  const [channelsText, setChannelsText] = useState('');
  const [kpi, setKpi] = useState('');
  const [constraintsText, setConstraintsText] = useState('');
  const [deadline, setDeadline] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    const p = brief.payload ?? {};
    setTitle(p.title ?? brief.title ?? '');
    setObjective(p.objective ?? '');
    setAudience(p.audience ?? '');
    setChannelsText(Array.isArray(p.channels) ? p.channels.join(', ') : '');
    setKpi(p.kpi ?? '');
    setConstraintsText(Array.isArray(p.constraints) ? p.constraints.join('\n') : '');
    setDeadline(p.deadline ?? '');
    setNotes(p.notes ?? '');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function splitLines(text: string): string[] {
    return text
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•]\s*/, '').trim())
      .filter(Boolean);
  }

  function splitCsv(text: string): string[] {
    return text
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim() || !objective.trim() || !audience.trim() || !kpi.trim()) {
      setError('Title, objective, audience, and KPI are required.');
      return;
    }

    setStatus('Saving brief…');
    setBusy(true);

    const res = await fetch(`/api/briefs/${brief.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        objective: objective.trim(),
        audience: audience.trim(),
        channels: splitCsv(channelsText),
        kpi: kpi.trim(),
        constraints: splitLines(constraintsText),
        deadline: deadline.trim() || null,
        notes: notes.trim() || null,
      }),
    });

    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Failed to save brief');
      setStatus('Failed to save brief');
      return;
    }

    setStatus('Brief updated.');
    setOpen(false);
    await onSaved();
  }

  return (
    <>
      <StatusLive message={status} />
      <Dialog.Root
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <Dialog.Trigger asChild>
          <button
            type="button"
            disabled={disabled}
            className="pal-btn-secondary pal-focus w-full lg:w-auto"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
            Edit brief
          </button>
        </Dialog.Trigger>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
          <Dialog.Content
            aria-describedby="edit-brief-description"
            className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 p-5 sm:p-6 space-y-4 border border-[var(--pal-border)]"
          >
            <div>
              <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
                Edit brief
              </Dialog.Title>
              <Dialog.Description id="edit-brief-description" className="text-sm pal-muted mt-1">
                Update the brief&rsquo;s fields. Existing artifacts are kept.
              </Dialog.Description>
            </div>

            <form onSubmit={onSubmit} aria-busy={busy} className="space-y-3">
              <div>
                <label htmlFor="eb-title" className="block text-sm font-medium text-[var(--pal-ink)] mb-1">
                  Title
                </label>
                <input
                  id="eb-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="pal-input"
                />
              </div>

              <div>
                <label htmlFor="eb-objective" className="block text-sm font-medium text-[var(--pal-ink)] mb-1">
                  Objective
                </label>
                <textarea
                  id="eb-objective"
                  rows={3}
                  required
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  className="pal-input"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="eb-audience" className="block text-sm font-medium text-[var(--pal-ink)] mb-1">
                    Audience
                  </label>
                  <input
                    id="eb-audience"
                    type="text"
                    required
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    className="pal-input"
                  />
                </div>
                <div>
                  <label htmlFor="eb-kpi" className="block text-sm font-medium text-[var(--pal-ink)] mb-1">
                    KPI
                  </label>
                  <input
                    id="eb-kpi"
                    type="text"
                    required
                    value={kpi}
                    onChange={(e) => setKpi(e.target.value)}
                    className="pal-input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="eb-channels" className="block text-sm font-medium text-[var(--pal-ink)] mb-1">
                  Channels (comma-separated)
                </label>
                <input
                  id="eb-channels"
                  type="text"
                  value={channelsText}
                  onChange={(e) => setChannelsText(e.target.value)}
                  placeholder="SEO, Email, Social"
                  className="pal-input"
                />
              </div>

              <div>
                <label htmlFor="eb-constraints" className="block text-sm font-medium text-[var(--pal-ink)] mb-1">
                  Constraints (one per line)
                </label>
                <textarea
                  id="eb-constraints"
                  rows={3}
                  value={constraintsText}
                  onChange={(e) => setConstraintsText(e.target.value)}
                  placeholder={'Budget capped\nNo new photography'}
                  className="pal-input"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="eb-deadline" className="block text-sm font-medium text-[var(--pal-ink)] mb-1">
                    Deadline (optional)
                  </label>
                  <input
                    id="eb-deadline"
                    type="text"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    placeholder="e.g. 2026-02-15"
                    className="pal-input"
                  />
                </div>
                <div>
                  <label htmlFor="eb-notes" className="block text-sm font-medium text-[var(--pal-ink)] mb-1">
                    Notes (optional)
                  </label>
                  <input
                    id="eb-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="pal-input"
                  />
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2"
                >
                  {error}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    disabled={busy}
                    className="pal-btn-secondary pal-focus w-full sm:w-auto"
                  >
                    Cancel
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={busy}
                  className="pal-btn-primary pal-focus w-full sm:w-auto"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Saving…
                    </>
                  ) : (
                    'Save changes'
                  )}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}