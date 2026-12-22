'use client';

import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, Pencil } from 'lucide-react';
import { StatusLive } from '@/components/status-live';

type FormState = {
  title: string;
  summary: string;
  objective: string;
  audience: string;
  audiencePainPoints: string;
  offer: string;
  coreMessage: string;
  keyMessages: string;
  differentiators: string;
  callToAction: string;
  channels: string;
  kpi: string;
  successMetrics: string;
  constraints: string;
  risks: string;
  deadline: string;
  firstSteps: string;
  assumptions: string;
  openQuestions: string;
  notes: string;
};

function listToText(list: unknown): string {
  if (!Array.isArray(list)) return '';
  return list.filter((x): x is string => typeof x === 'string').join('\n');
}

function formFromBrief(brief: { id: string; title: string; payload: any }): FormState {
  const p = brief.payload ?? {};
  return {
    title: p.title ?? brief.title ?? '',
    summary: p.summary ?? '',
    objective: p.objective ?? '',
    audience: p.audience ?? '',
    audiencePainPoints: listToText(p.audiencePainPoints),
    offer: p.offer ?? '',
    coreMessage: p.coreMessage ?? '',
    keyMessages: listToText(p.keyMessages),
    differentiators: listToText(p.differentiators),
    callToAction: p.callToAction ?? '',
    channels: Array.isArray(p.channels) ? p.channels.join(', ') : '',
    kpi: p.kpi ?? '',
    successMetrics: listToText(p.successMetrics),
    constraints: listToText(p.constraints),
    risks: listToText(p.risks),
    deadline: p.deadline ?? '',
    firstSteps: listToText(p.firstSteps),
    assumptions: listToText(p.assumptions),
    openQuestions: listToText(p.openQuestions),
    notes: p.notes ?? '',
  };
}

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
  const [form, setForm] = useState<FormState>(() => formFromBrief(brief));

  useEffect(() => {
    if (!open) return;
    setForm(formFromBrief(brief));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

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

    if (
      !form.title.trim() ||
      !form.objective.trim() ||
      !form.audience.trim() ||
      !form.kpi.trim()
    ) {
      setError('Title, objective, audience, and KPI are required.');
      return;
    }

    setStatus('Saving brief…');
    setBusy(true);

    const res = await fetch(`/api/briefs/${brief.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: form.title.trim(),
        summary: form.summary.trim(),
        objective: form.objective.trim(),
        audience: form.audience.trim(),
        audiencePainPoints: splitLines(form.audiencePainPoints),
        offer: form.offer.trim() || null,
        coreMessage: form.coreMessage.trim(),
        keyMessages: splitLines(form.keyMessages),
        differentiators: splitLines(form.differentiators),
        callToAction: form.callToAction.trim(),
        channels: splitCsv(form.channels),
        kpi: form.kpi.trim(),
        successMetrics: splitLines(form.successMetrics),
        constraints: splitLines(form.constraints),
        risks: splitLines(form.risks),
        deadline: form.deadline.trim() || null,
        firstSteps: splitLines(form.firstSteps),
        assumptions: splitLines(form.assumptions),
        openQuestions: splitLines(form.openQuestions),
        notes: form.notes.trim() || null,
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

  const labelClass = 'block text-sm font-medium text-[var(--pal-ink)] mb-1.5';
  const hintClass = 'text-xs pal-muted mt-1';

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
            className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-2xl max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 p-5 sm:p-6 space-y-4 border border-[var(--pal-border)]"
          >
            <div>
              <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
                Edit brief
              </Dialog.Title>
              <Dialog.Description id="edit-brief-description" className="text-sm pal-muted mt-1">
                Update the brief&rsquo;s fields. Existing artifacts are kept.
              </Dialog.Description>
            </div>

            <form onSubmit={onSubmit} aria-busy={busy} className="space-y-5">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                  Overview
                </h3>

                <div>
                  <label htmlFor="eb-title" className={labelClass}>
                    Title
                  </label>
                  <input
                    id="eb-title"
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setField('title', e.target.value)}
                    className="pal-input"
                  />
                </div>

                <div>
                  <label htmlFor="eb-summary" className={labelClass}>
                    Summary
                  </label>
                  <textarea
                    id="eb-summary"
                    rows={2}
                    value={form.summary}
                    onChange={(e) => setField('summary', e.target.value)}
                    className="pal-input"
                  />
                </div>

                <div>
                  <label htmlFor="eb-objective" className={labelClass}>
                    Objective
                  </label>
                  <textarea
                    id="eb-objective"
                    rows={2}
                    required
                    value={form.objective}
                    onChange={(e) => setField('objective', e.target.value)}
                    className="pal-input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="eb-audience" className={labelClass}>
                      Audience
                    </label>
                    <input
                      id="eb-audience"
                      type="text"
                      required
                      value={form.audience}
                      onChange={(e) => setField('audience', e.target.value)}
                      className="pal-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="eb-offer" className={labelClass}>
                      Offer (optional)
                    </label>
                    <input
                      id="eb-offer"
                      type="text"
                      value={form.offer}
                      onChange={(e) => setField('offer', e.target.value)}
                      className="pal-input"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                  Messaging
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="eb-coreMessage" className={labelClass}>
                      Core message
                    </label>
                    <input
                      id="eb-coreMessage"
                      type="text"
                      value={form.coreMessage}
                      onChange={(e) => setField('coreMessage', e.target.value)}
                      className="pal-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="eb-callToAction" className={labelClass}>
                      Call to action
                    </label>
                    <input
                      id="eb-callToAction"
                      type="text"
                      value={form.callToAction}
                      onChange={(e) => setField('callToAction', e.target.value)}
                      className="pal-input"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="eb-painPoints" className={labelClass}>
                    Audience pain points
                  </label>
                  <textarea
                    id="eb-painPoints"
                    rows={3}
                    value={form.audiencePainPoints}
                    onChange={(e) => setField('audiencePainPoints', e.target.value)}
                    placeholder={'One per line\nGoing back and forth for weeks\nUnsure who stays on after launch'}
                    className="pal-input"
                  />
                  <p className={hintClass}>One per line.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="eb-keyMessages" className={labelClass}>
                      Key messages
                    </label>
                    <textarea
                      id="eb-keyMessages"
                      rows={3}
                      value={form.keyMessages}
                      onChange={(e) => setField('keyMessages', e.target.value)}
                      placeholder={'One per line\nSame team designs, builds, and stays on'}
                      className="pal-input"
                    />
                    <p className={hintClass}>One per line.</p>
                  </div>
                  <div>
                    <label htmlFor="eb-differentiators" className={labelClass}>
                      Differentiators
                    </label>
                    <textarea
                      id="eb-differentiators"
                      rows={3}
                      value={form.differentiators}
                      onChange={(e) => setField('differentiators', e.target.value)}
                      placeholder={'One per line\nEnd-to-end studio, no hand-offs'}
                      className="pal-input"
                    />
                    <p className={hintClass}>One per line.</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                  Plan &amp; success
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="eb-kpi" className={labelClass}>
                      KPI
                    </label>
                    <input
                      id="eb-kpi"
                      type="text"
                      required
                      value={form.kpi}
                      onChange={(e) => setField('kpi', e.target.value)}
                      className="pal-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="eb-deadline" className={labelClass}>
                      Deadline (optional)
                    </label>
                    <input
                      id="eb-deadline"
                      type="text"
                      value={form.deadline}
                      onChange={(e) => setField('deadline', e.target.value)}
                      placeholder="e.g. 2026-02-15"
                      className="pal-input"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="eb-channels" className={labelClass}>
                    Channels (comma-separated)
                  </label>
                  <input
                    id="eb-channels"
                    type="text"
                    value={form.channels}
                    onChange={(e) => setField('channels', e.target.value)}
                    placeholder="SEO, Email, LinkedIn"
                    className="pal-input"
                  />
                </div>

                <div>
                  <label htmlFor="eb-successMetrics" className={labelClass}>
                    Success metrics
                  </label>
                  <textarea
                    id="eb-successMetrics"
                    rows={2}
                    value={form.successMetrics}
                    onChange={(e) => setField('successMetrics', e.target.value)}
                    placeholder={'One per line\n40 qualified leads in 4 weeks'}
                    className="pal-input"
                  />
                  <p className={hintClass}>One per line.</p>
                </div>

                <div>
                  <label htmlFor="eb-firstSteps" className={labelClass}>
                    First steps
                  </label>
                  <textarea
                    id="eb-firstSteps"
                    rows={3}
                    value={form.firstSteps}
                    onChange={(e) => setField('firstSteps', e.target.value)}
                    placeholder={'One per line, in order\nConfirm lead magnet with client\nDraft landing page copy'}
                    className="pal-input"
                  />
                  <p className={hintClass}>One per line, in order.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="eb-constraints" className={labelClass}>
                      Constraints
                    </label>
                    <textarea
                      id="eb-constraints"
                      rows={3}
                      value={form.constraints}
                      onChange={(e) => setField('constraints', e.target.value)}
                      placeholder={'One per line\nCampaign run time limited to 4 weeks'}
                      className="pal-input"
                    />
                    <p className={hintClass}>One per line.</p>
                  </div>
                  <div>
                    <label htmlFor="eb-risks" className={labelClass}>
                      Risks / watch-outs
                    </label>
                    <textarea
                      id="eb-risks"
                      rows={3}
                      value={form.risks}
                      onChange={(e) => setField('risks', e.target.value)}
                      placeholder={'One per line\nTight 4-week window'}
                      className="pal-input"
                    />
                    <p className={hintClass}>One per line.</p>
                  </div>
                </div>
              </div>

              <details className="rounded-xl border border-[var(--pal-border)] p-3.5">
                <summary className="cursor-pointer text-sm font-semibold text-[var(--pal-ink)]">
                  Assumptions, open questions &amp; notes
                </summary>
                <div className="space-y-3 mt-3">
                  <div>
                    <label htmlFor="eb-assumptions" className={labelClass}>
                      Assumptions
                    </label>
                    <textarea
                      id="eb-assumptions"
                      rows={3}
                      value={form.assumptions}
                      onChange={(e) => setField('assumptions', e.target.value)}
                      placeholder={'One per line\nAssumed a 4-week campaign window'}
                      className="pal-input"
                    />
                    <p className={hintClass}>One per line.</p>
                  </div>
                  <div>
                    <label htmlFor="eb-openQuestions" className={labelClass}>
                      Open questions
                    </label>
                    <textarea
                      id="eb-openQuestions"
                      rows={3}
                      value={form.openQuestions}
                      onChange={(e) => setField('openQuestions', e.target.value)}
                      placeholder={'One per line\nIs the budget approved?'}
                      className="pal-input"
                    />
                    <p className={hintClass}>One per line.</p>
                  </div>
                  <div>
                    <label htmlFor="eb-notes" className={labelClass}>
                      Notes (optional)
                    </label>
                    <input
                      id="eb-notes"
                      type="text"
                      value={form.notes}
                      onChange={(e) => setField('notes', e.target.value)}
                      className="pal-input"
                    />
                  </div>
                </div>
              </details>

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