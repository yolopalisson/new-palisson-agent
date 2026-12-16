'use client';

import { useEffect, useState } from 'react';
import { CopyButton } from '@/components/copy-button';
import { outreachToText } from '@/lib/format';

type Artifact = {
  id: string;
  type: string;
  payload: any;
  status: string;
  createdAt: string;
};

export default function ApprovalsPage() {
  const [items, setItems] = useState<Artifact[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toOverrides, setToOverrides] = useState<Record<string, string>>({});

  async function load() {
    const res = await fetch('/api/approvals');
    if (res.ok) setItems(await res.json());
  }

  useEffect(() => { load(); }, []);

  async function approve(id: string) {
    setError(null); setBusyId(id);
    const res = await fetch(`/api/approvals/${id}/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ to: toOverrides[id] ?? undefined }),
    });
    setBusyId(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Approve & send failed'); return;
    }
    await load();
  }

  async function reject(id: string) {
    setError(null); setBusyId(id);
    const res = await fetch(`/api/approvals/${id}/reject`, { method: 'POST' });
    setBusyId(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Reject failed'); return;
    }
    await load();
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Approvals</h1>
        <p className="text-neutral-600 mt-1">Outreach drafts wait here until you approve sending via Titan SMTP.</p>
      </header>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      {items.length === 0 && <p className="text-sm text-neutral-500">No approval items yet.</p>}

      <div className="space-y-4">
        {items.map((a) => (
          <article key={a.id} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="font-semibold">{a.payload?.subject ?? 'Outreach draft'}</h2>
                <p className="text-xs text-neutral-500">Status: {a.status} · {new Date(a.createdAt).toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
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
                      className="px-4 py-2 bg-neutral-900 text-white rounded-lg text-sm font-medium hover:bg-neutral-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
                    >
                      {busyId === a.id ? 'Working…' : 'Approve & send'}
                    </button>
                    <button
                      type="button"
                      onClick={() => reject(a.id)}
                      disabled={busyId === a.id}
                      className="px-4 py-2 border border-neutral-300 bg-white rounded-lg text-sm font-medium hover:bg-neutral-50 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>

            {a.status === 'draft' && (
              <div>
                <label htmlFor={`to-${a.id}`} className="block text-xs font-medium text-neutral-600 mb-1">Send to</label>
                <input
                  id={`to-${a.id}`}
                  type="email"
                  defaultValue={a.payload?.to ?? ''}
                  onChange={(e) => setToOverrides((prev) => ({ ...prev, [a.id]: e.target.value }))}
                  className="w-full max-w-sm px-3 py-1.5 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
                />
              </div>
            )}

            <pre className="text-sm whitespace-pre-wrap font-sans text-neutral-800 border-t border-neutral-100 pt-3">{a.payload?.body}</pre>
            {a.payload?.rationale && (
              <p className="text-xs text-neutral-500">Why: {a.payload.rationale}</p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}