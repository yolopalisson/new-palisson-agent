'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { motion } from 'motion/react';
import { Loader2, MailCheck, Send } from 'lucide-react';
import { CopyButton } from '@/components/copy-button';
import { DeleteApprovalButton } from '@/components/delete-approval-button';
import { DraftHistoryDialog, type DraftVersion } from '@/components/draft-history-dialog';
import { BrandVoiceBadge } from '@/components/brand-voice-badge';
import { QualityScorecard } from '@/components/quality-scorecard';
import { StatusLive } from '@/components/status-live';
import { outreachToText } from '@/lib/format';

type OutreachPayload = {
  to?: string;
  cc?: string[] | string | null;
  recipientName?: string | null;
  subject?: string;
  body?: string;
  rationale?: string;
  sentAt?: string;
  messageId?: string;
  accepted?: string[];
  history?: DraftVersion[];
};

type Artifact = {
  id: string;
  type: string;
  payload: OutreachPayload;
  status: string;
  requiresApproval: boolean;
  createdAt: string;
  brandVoiceCheck?: {
    passed: boolean;
    bannedPhrasesFound: string[];
    checkedAt: string;
  };
};

type DraftForm = { to: string; cc: string; subject: string; body: string };

type ConfirmTarget = {
  id: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ccToInput(cc: OutreachPayload['cc']): string {
  if (Array.isArray(cc)) return cc.filter(Boolean).join(', ');
  if (typeof cc === 'string') return cc;
  return '';
}

function formFromPayload(payload: OutreachPayload): DraftForm {
  return {
    to: payload.to ?? '',
    cc: ccToInput(payload.cc),
    subject: payload.subject ?? '',
    body: payload.body ?? '',
  };
}

function parseCcInput(input: string): { valid: string[]; invalid: string[] } {
  const parts = input
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const p of parts) {
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (EMAIL_RE.test(p)) valid.push(p);
    else invalid.push(p);
  }
  return { valid, invalid };
}

function validateForm(form: DraftForm): string | null {
  if (!EMAIL_RE.test(form.to.trim())) return 'Enter a valid recipient email.';
  const cc = parseCcInput(form.cc);
  if (cc.invalid.length) return `Invalid CC email: ${cc.invalid[0]}`;
  if (!form.subject.trim()) return 'Subject is required.';
  if (!form.body.trim()) return 'Email body is required.';
  if (form.body.length > 20_000) return 'Email body is too long (max 20,000 characters).';
  return null;
}

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === 'approved' || status === 'sent'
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

function SendConfirmDialog({
  target,
  busy,
  onCancel,
  onConfirm,
}: {
  target: ConfirmTarget | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cc = target ? parseCcInput(target.cc).valid : [];

  return (
    <Dialog.Root
      open={!!target}
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby="send-confirm-description"
          className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 p-5 sm:p-6 space-y-4 border border-[var(--pal-border)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
                Send outreach email?
              </Dialog.Title>
              <Dialog.Description id="send-confirm-description" className="text-sm pal-muted mt-1">
                This sends immediately via Titan SMTP and cannot be undone.
              </Dialog.Description>
            </div>
            <span aria-hidden="true" className="pal-mark w-9 h-9 text-sm shrink-0">
              <Send className="w-4 h-4" />
            </span>
          </div>

          {target && (
            <div className="space-y-3 text-sm">
              <dl className="grid grid-cols-1 gap-2 pal-card-muted p-3.5">
                <div>
                  <dt className="text-xs uppercase tracking-wide pal-muted font-semibold">To</dt>
                  <dd className="text-[var(--pal-ink)] break-all">{target.to.trim()}</dd>
                </div>
                {cc.length > 0 && (
                  <div>
                    <dt className="text-xs uppercase tracking-wide pal-muted font-semibold">Cc</dt>
                    <dd className="text-[var(--pal-ink)] break-all">{cc.join(', ')}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs uppercase tracking-wide pal-muted font-semibold">Subject</dt>
                  <dd className="text-[var(--pal-ink)]">{target.subject.trim()}</dd>
                </div>
              </dl>

              <div>
                <p className="text-xs uppercase tracking-wide pal-muted font-semibold mb-1">
                  Message
                </p>
                <pre className="max-h-56 overflow-y-auto text-sm whitespace-pre-wrap break-words font-sans text-[var(--pal-ink)] bg-[var(--pal-paper)] border border-[var(--pal-border)] rounded-lg p-3.5">
                  {target.body}
                </pre>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Dialog.Close asChild>
              <button
                type="button"
                disabled={busy}
                autoFocus
                className="pal-btn-secondary pal-focus w-full sm:w-auto"
              >
                Cancel
              </button>
            </Dialog.Close>
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className="pal-btn-primary pal-focus w-full sm:w-auto"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Sending…
                </>
              ) : (
                'Confirm & send'
              )}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function ApprovalsPage() {
  const [items, setItems] = useState<Artifact[]>([]);
  const [forms, setForms] = useState<Record<string, DraftForm>>({});
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const dirtyRef = useRef<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);

  const [queueQuery, setQueueQuery] = useState('');
  const [queueStatusFilter, setQueueStatusFilter] = useState('all');

  const [testTo, setTestTo] = useState('');
  const [testLoading, setTestLoading] = useState(false);
  const [testMessage, setTestMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    null
  );

  const markDirty = useCallback((id: string, value: boolean) => {
    dirtyRef.current = { ...dirtyRef.current, [id]: value };
    setDirty(dirtyRef.current);
  }, []);

  const load = useCallback(async () => {
    const res = await fetch('/api/approvals');
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Failed to load approvals');
      return;
    }
    const rows: Artifact[] = await res.json();
    setItems(rows);

    const nextDirty: Record<string, boolean> = {};
    for (const row of rows) {
      if (row.status === 'draft' && dirtyRef.current[row.id]) nextDirty[row.id] = true;
    }
    dirtyRef.current = nextDirty;
    setDirty(nextDirty);

    setForms((prev) => {
      const next: Record<string, DraftForm> = {};
      for (const row of rows) {
        if (row.status !== 'draft') continue;
        next[row.id] =
          dirtyRef.current[row.id] && prev[row.id]
            ? prev[row.id]
            : formFromPayload(row.payload ?? {});
      }
      return next;
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const statuses = useMemo(
    () => Array.from(new Set(items.map((i) => i.status))),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = queueQuery.trim().toLowerCase();
    return items.filter((a) => {
      if (queueStatusFilter !== 'all' && a.status !== queueStatusFilter) return false;
      if (!q) return true;
      const p = a.payload ?? {};
      const form = forms[a.id];
      const hay = [
        form?.subject ?? p.subject ?? '',
        form?.to ?? p.to ?? '',
        p.recipientName ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, forms, queueQuery, queueStatusFilter]);

  function updateField(id: string, field: keyof DraftForm, value: string) {
    setForms((prev) => {
      const current =
        prev[id] ?? formFromPayload(items.find((i) => i.id === id)?.payload ?? {});
      return { ...prev, [id]: { ...current, [field]: value } };
    });
    markDirty(id, true);
  }

  function restoreVersion(id: string, v: DraftVersion) {
    setForms((prev) => {
      const current =
        prev[id] ?? formFromPayload(items.find((i) => i.id === id)?.payload ?? {});
      return {
        ...prev,
        [id]: {
          to: v.to ?? '',
          cc: v.cc !== undefined ? ccToInput(v.cc) : current.cc,
          subject: v.subject ?? '',
          body: v.body ?? '',
        },
      };
    });
    markDirty(id, true);
    setStatus(
      `Loaded saved version from ${new Date(v.savedAt).toLocaleString()} into the editor. Save draft to keep it.`
    );
  }

  function handleDeleted(deletedId: string) {
    setItems((prev) => prev.filter((item) => item.id !== deletedId));
    setForms((prev) => {
      if (!(deletedId in prev)) return prev;
      const next = { ...prev };
      delete next[deletedId];
      return next;
    });
    markDirty(deletedId, false);
    setStatus('Outreach item deleted.');
  }

  async function saveDraft(id: string) {
    const form = forms[id];
    if (!form) return;

    const validation = validateForm(form);
    if (validation) {
      setError(validation);
      setStatus(validation);
      return;
    }

    setError(null);
    setStatus('Saving draft…');
    setSavingId(id);

    const res = await fetch(`/api/artifacts/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        to: form.to.trim(),
        cc: form.cc,
        subject: form.subject,
        body: form.body,
      }),
    });

    setSavingId(null);

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Failed to save draft');
      setStatus('Failed to save draft');
      return;
    }

    const updated: Artifact = await res.json();
    setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
    setForms((prev) => ({ ...prev, [id]: formFromPayload(updated.payload) }));
    markDirty(id, false);
    setStatus('Draft saved.');
  }

  function openSendConfirm(id: string) {
    const form = forms[id];
    if (!form) return;

    const validation = validateForm(form);
    if (validation) {
      setError(validation);
      setStatus(validation);
      return;
    }

    setError(null);
    setConfirmTarget({
      id,
      to: form.to.trim(),
      cc: form.cc,
      subject: form.subject.trim(),
      body: form.body,
    });
  }

  async function confirmSend() {
    if (!confirmTarget) return;
    const target = confirmTarget;

    setError(null);
    setStatus('Sending approved outreach…');
    setBusyId(target.id);

    const cc = parseCcInput(target.cc).valid;

    const res = await fetch(`/api/approvals/${target.id}/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        to: target.to,
        cc,
        subject: target.subject,
        body: target.body,
      }),
    });

    setBusyId(null);
    setConfirmTarget(null);

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Approve & send failed');
      setStatus('Approve and send failed');
      return;
    }

    markDirty(target.id, false);
    await load();
    setStatus('Approved outreach sent.');
  }

  async function reject(id: string) {
    setError(null);
    setStatus('Rejecting outreach draft…');
    setBusyId(id);

    const res = await fetch(`/api/approvals/${id}/reject`, { method: 'POST' });

    setBusyId(null);

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Reject failed');
      setStatus('Reject failed');
      return;
    }

    markDirty(id, false);
    await load();
    setStatus('Outreach draft rejected.');
  }

  async function onTestEmail(e: React.FormEvent) {
    e.preventDefault();
    setTestMessage(null);

    const to = testTo.trim();
    if (!EMAIL_RE.test(to)) {
      setTestMessage({ kind: 'error', text: 'Enter a valid email address.' });
      return;
    }

    setTestLoading(true);
    setStatus('Sending test email…');

    const res = await fetch('/api/email/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ to }),
    });

    setTestLoading(false);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const msg = data.error ?? 'Test email failed';
      setTestMessage({ kind: 'error', text: msg });
      setStatus('Test email failed');
      return;
    }

    setTestMessage({
      kind: 'ok',
      text: `Test email sent to ${to}.${data.messageId ? ` Message ID: ${data.messageId}` : ''}`,
    });
    setTestTo('');
    setStatus('Test email sent.');
  }

  return (
    <div className="space-y-8">
      <StatusLive message={status} />

      <header className="pal-enter">
        <p className="pal-eyebrow">Human-in-the-loop</p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
          Approvals
        </h1>
        <p className="pal-muted mt-1 text-sm sm:text-base">
          Edit outreach drafts, verify Titan SMTP, and approve sending.
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2"
        >
          {error}
        </p>
      )}

      <section
        aria-labelledby="email-test-heading"
        className="pal-card pal-enter p-5 sm:p-6 space-y-4"
        style={{ animationDelay: '40ms' }}
      >
        <div>
          <h2 id="email-test-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
            Email delivery test
          </h2>
          <p className="text-sm pal-muted mt-1">
            Send a test message through Titan SMTP to confirm credentials and deliverability.
          </p>
        </div>

        <form onSubmit={onTestEmail} className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="w-full sm:max-w-sm">
            <label
              htmlFor="test-to"
              className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
            >
              Recipient email
            </label>
            <input
              id="test-to"
              type="email"
              required
              autoComplete="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="you@yourdomain.com"
              className="pal-input"
            />
          </div>
          <button
            type="submit"
            disabled={testLoading}
            className="pal-btn-secondary pal-focus w-full sm:w-auto"
          >
            {testLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Sending test…
              </>
            ) : (
              <>
                <MailCheck className="w-4 h-4" aria-hidden="true" />
                Send test email
              </>
            )}
          </button>
        </form>

        {testMessage && (
          <p
            role={testMessage.kind === 'error' ? 'alert' : 'status'}
            className={
              testMessage.kind === 'error'
                ? 'text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2 break-words'
                : 'text-sm text-[var(--pal-success-text)] bg-[var(--pal-success-bg)] border border-[#bfe0d8] rounded-lg px-3 py-2 break-words'
            }
          >
            {testMessage.text}
          </p>
        )}
      </section>

      <section aria-labelledby="approvals-list-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <h2
            id="approvals-list-heading"
            className="text-lg font-semibold text-[var(--pal-ink)]"
          >
            Outreach queue
          </h2>
          <p className="text-xs pal-muted">Drafts are listed first.</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="queue-search" className="sr-only">
              Search outreach queue
            </label>
            <input
              id="queue-search"
              type="search"
              value={queueQuery}
              onChange={(e) => setQueueQuery(e.target.value)}
              placeholder="Search subject, recipient, or name"
              className="pal-input"
            />
          </div>
          <div className="w-full sm:w-44">
            <label htmlFor="queue-status-filter" className="sr-only">
              Filter outreach by status
            </label>
            <select
              id="queue-status-filter"
              value={queueStatusFilter}
              onChange={(e) => setQueueStatusFilter(e.target.value)}
              className="pal-input"
            >
              <option value="all">All statuses</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p role="status" aria-live="polite" className="text-xs pal-muted">
          Showing {filteredItems.length} of {items.length} items
        </p>

        {items.length === 0 && (
          <div className="pal-card p-6">
            <p className="text-sm pal-muted">No approval items yet.</p>
          </div>
        )}

        {items.length > 0 && filteredItems.length === 0 && (
          <div className="pal-card p-6">
            <p className="text-sm pal-muted">No outreach items match your filter.</p>
          </div>
        )}

        <div className="space-y-4">
          {filteredItems.map((a, index) => {
            const history = Array.isArray(a.payload?.history) ? a.payload.history : [];

            if (a.status === 'draft') {
              const form = forms[a.id] ?? formFromPayload(a.payload ?? {});
              const parsedCc = parseCcInput(form.cc).valid;
              const isBusy = busyId === a.id || savingId === a.id;

              const toolbarCount = 4 + (history.length > 0 ? 1 : 0) + 1;
              const deleteFullWidth = toolbarCount % 2 === 1;

              return (
                <motion.article
                  key={a.id}
                  layout
                  aria-busy={isBusy}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.24,
                    ease: [0.2, 0.8, 0.2, 1],
                    delay: Math.min(index, 5) * 0.04,
                  }}
                  className="pal-card p-4 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[var(--pal-ink)] text-base sm:text-lg break-words">
                        {form.subject.trim() || 'Untitled outreach draft'}
                      </h3>
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <StatusBadge status={a.status} />
                        <BrandVoiceBadge check={a.brandVoiceCheck} />
                        <span className="text-xs pal-muted">
                          Created {new Date(a.createdAt).toLocaleString()}
                        </span>
                        {dirty[a.id] && (
                          <span className="text-xs font-medium text-[var(--pal-accent)]">
                            Unsaved changes
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-wrap sm:items-center sm:w-auto">
                      <CopyButton
                        text={outreachToText({
                          ...a.payload,
                          ...form,
                          cc: parsedCc,
                        })}
                        label="Copy email"
                        copiedLabel="Copied email"
                        size="md"
                        fullWidth
                      />
                      <button
                        type="button"
                        onClick={() => saveDraft(a.id)}
                        disabled={savingId === a.id || busyId === a.id || !dirty[a.id]}
                        className="pal-btn-secondary pal-focus w-full sm:w-auto"
                      >
                        {savingId === a.id ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            Saving…
                          </>
                        ) : (
                          'Save draft'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openSendConfirm(a.id)}
                        disabled={busyId === a.id || savingId === a.id}
                        className="pal-btn-primary pal-focus w-full sm:w-auto"
                      >
                        {busyId === a.id ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            Working…
                          </>
                        ) : (
                          'Approve & send'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => reject(a.id)}
                        disabled={busyId === a.id || savingId === a.id}
                        className="pal-btn-secondary pal-focus w-full sm:w-auto"
                      >
                        Reject
                      </button>

                      {history.length > 0 && (
                        <DraftHistoryDialog
                          history={history}
                          onRestore={(v) => restoreVersion(a.id, v)}
                        />
                      )}

                      <div className={deleteFullWidth ? 'col-span-2 sm:contents' : 'sm:contents'}>
                        <DeleteApprovalButton
                          artifactId={a.id}
                          subject={form.subject.trim() || a.payload?.subject || 'outreach draft'}
                          recipient={form.to.trim() || a.payload?.to}
                          status={a.status}
                          disabled={isBusy}
                          onDeleted={handleDeleted}
                        />
                      </div>
                    </div>
                  </div>

                  <QualityScorecard
                    type="outreach"
                    payload={a.payload}
                    brandVoiceCheck={a.brandVoiceCheck}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor={`to-${a.id}`}
                        className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
                      >
                        Send to
                      </label>
                      <input
                        id={`to-${a.id}`}
                        type="email"
                        value={form.to}
                        onChange={(e) => updateField(a.id, 'to', e.target.value)}
                        className="pal-input"
                        autoComplete="email"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`cc-${a.id}`}
                        className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
                      >
                        CC (optional)
                      </label>
                      <input
                        id={`cc-${a.id}`}
                        type="text"
                        value={form.cc}
                        onChange={(e) => updateField(a.id, 'cc', e.target.value)}
                        placeholder="name@example.com, another@example.com"
                        className="pal-input"
                      />
                      <p className="text-xs pal-muted mt-1">
                        Separate multiple addresses with commas.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`subject-${a.id}`}
                      className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
                    >
                      Subject
                    </label>
                    <input
                      id={`subject-${a.id}`}
                      type="text"
                      value={form.subject}
                      onChange={(e) => updateField(a.id, 'subject', e.target.value)}
                      maxLength={200}
                      className="pal-input"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`body-${a.id}`}
                      className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
                    >
                      Message
                    </label>
                    <textarea
                      id={`body-${a.id}`}
                      rows={8}
                      value={form.body}
                      onChange={(e) => updateField(a.id, 'body', e.target.value)}
                      maxLength={20_000}
                      className="pal-input font-sans"
                    />
                    <p className="text-xs pal-muted mt-1">
                      A studio signature is appended automatically on send if missing.
                    </p>
                  </div>

                  {a.payload?.rationale && (
                    <p className="text-xs pal-muted">Why: {a.payload.rationale}</p>
                  )}
                </motion.article>
              );
            }

            const ccList = Array.isArray(a.payload?.cc)
              ? a.payload.cc.filter(Boolean)
              : typeof a.payload?.cc === 'string' && a.payload.cc.trim()
                ? [a.payload.cc.trim()]
                : [];

            const processedCount = 2 + (history.length > 0 ? 1 : 0);
            const deleteFullWidth = processedCount % 2 === 1;

            return (
              <motion.article
                key={a.id}
                layout
                aria-busy={busyId === a.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.24,
                  ease: [0.2, 0.8, 0.2, 1],
                  delay: Math.min(index, 5) * 0.04,
                }}
                className="pal-card p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-[var(--pal-ink)] text-base sm:text-lg break-words">
                      {a.payload?.subject ?? 'Outreach'}
                    </h3>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <StatusBadge status={a.status} />
                      <BrandVoiceBadge check={a.brandVoiceCheck} />
                      <span className="text-xs pal-muted">
                        Created {new Date(a.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:items-center sm:w-auto">
                    <CopyButton
                      text={outreachToText(a.payload)}
                      label="Copy email"
                      copiedLabel="Copied email"
                      fullWidth
                    />
                    {history.length > 0 && (
                      <DraftHistoryDialog history={history} compact />
                    )}
                    <div className={deleteFullWidth ? 'col-span-2 sm:contents' : 'sm:contents'}>
                      <DeleteApprovalButton
                        artifactId={a.id}
                        subject={a.payload?.subject ?? 'Outreach'}
                        recipient={a.payload?.to}
                        status={a.status}
                        compact
                        disabled={busyId === a.id}
                        onDeleted={handleDeleted}
                      />
                    </div>
                  </div>
                </div>

                <QualityScorecard
                  type="outreach"
                  payload={a.payload}
                  brandVoiceCheck={a.brandVoiceCheck}
                />

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">To</dt>
                    <dd className="mt-0.5 text-[var(--pal-ink)] break-all">
                      {a.payload?.to ?? '—'}
                    </dd>
                  </div>

                  {ccList.length > 0 && (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">Cc</dt>
                      <dd className="mt-0.5 text-[var(--pal-ink)] break-all">
                        {ccList.join(', ')}
                      </dd>
                    </div>
                  )}

                  {a.payload?.sentAt && (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">
                        Sent
                      </dt>
                      <dd className="mt-0.5 text-[var(--pal-ink)]">
                        {new Date(a.payload.sentAt).toLocaleString()}
                      </dd>
                    </div>
                  )}

                  {a.payload?.messageId && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">
                        Message ID
                      </dt>
                      <dd className="mt-0.5 font-mono text-xs text-[var(--pal-ink)] break-all">
                        {a.payload.messageId}
                      </dd>
                    </div>
                  )}
                </dl>

                <pre className="text-sm whitespace-pre-wrap break-words font-sans text-[var(--pal-ink)] bg-[var(--pal-paper)] border border-[var(--pal-border)] rounded-lg p-3.5">
                  {a.payload?.body}
                </pre>

                {a.payload?.rationale && (
                  <p className="text-xs pal-muted">Why: {a.payload.rationale}</p>
                )}
              </motion.article>
            );
          })}
        </div>
      </section>

      <SendConfirmDialog
        target={confirmTarget}
        busy={!!confirmTarget && busyId === confirmTarget.id}
        onCancel={() => {
          if (!busyId) setConfirmTarget(null);
        }}
        onConfirm={confirmSend}
      />
    </div>
  );
}