'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { CopyButton } from '@/components/copy-button';
import { StatusLive } from '@/components/status-live';
import { outreachToText } from '@/lib/format';

type Artifact = {
  id: string;
  type: string;
  payload: any;
  status: string;
  createdAt: string;
};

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

export default function ApprovalsPage() {
  const [items, setItems] = useState<Artifact[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [toOverrides, setToOverrides] = useState<Record<string, string>>({});

  async function load() {
    const res = await fetch('/api/approvals');
    if (res.ok) setItems(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  async function approve(id: string) {
    setError(null);
    setStatus('Sending approved outreach…');
    setBusyId(id);
    const res = await fetch(`/api/approvals/${id}/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ to: toOverrides[id] ?? undefined }),
    });
    setBusyId(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Approve & send failed');
      setStatus('Approve and send failed');
      return;
    }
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
    await load();
    setStatus('Outreach draft rejected.');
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
          Outreach drafts wait here until you approve sending via Titan SMTP.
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

      {items.length === 0 && (
        <div className="pal-card p-6">
          <p className="text-sm pal-muted">No approval items yet.</p>
        </div>
      )}

      <div className="space-y-4">
        {items.map((a, index) => (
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
              <div>
                <h2 className="font-semibold text-[var(--pal-ink)] text-base sm:text-lg">
                  {a.payload?.subject ?? 'Outreach draft'}
                </h2>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <StatusBadge status={a.status} />
                  <span className="text-xs pal-muted">
                    {new Date(a.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <CopyButton
                  text={outreachToText({
                    ...a.payload,
                    to: toOverrides[a.id] ?? a.payload?.to,
                  })}
                  label="Copy email"
                  copiedLabel="Copied email"
                />
                {a.status === 'draft' && (
                  <>
                    <button
                      type="button"
                      onClick={() => approve(a.id)}
                      disabled={busyId === a.id}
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
                      disabled={busyId === a.id}
                      className="pal-btn-secondary pal-focus w-full sm:w-auto"
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>

            {a.status === 'draft' && (
              <div>
                <label
                  htmlFor={`to-${a.id}`}
                  className="block text-xs font-semibold uppercase tracking-wide pal-muted mb-1.5"
                >
                  Send to
                </label>
                <input
                  id={`to-${a.id}`}
                  type="email"
                  defaultValue={a.payload?.to ?? ''}
                  onChange={(e) =>
                    setToOverrides((prev) => ({ ...prev, [a.id]: e.target.value }))
                  }
                  className="pal-input sm:max-w-sm"
                />
              </div>
            )}

            <pre className="text-sm whitespace-pre-wrap break-words font-sans text-[var(--pal-ink)] bg-[var(--pal-paper)] border border-[var(--pal-border)] rounded-lg p-3.5">
              {a.payload?.body}
            </pre>
            {a.payload?.rationale && (
              <p className="text-xs pal-muted">Why: {a.payload.rationale}</p>
            )}
          </motion.article>
        ))}
      </div>
    </div>
  );
}