'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { StatusLive } from '@/components/status-live';
import { ImportBriefDialog } from '@/components/import-brief-dialog';
import { BriefCompletenessBadge } from '@/components/brief-completeness-badge';

type BriefRow = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  payload: { summary?: string; objective?: string };
};

export default function BriefsPage() {
  const [briefs, setBriefs] = useState<BriefRow[]>([]);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  async function load() {
    const res = await fetch('/api/briefs');
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setListError(data.error ?? 'Failed to load briefs');
      return;
    }
    setListError(null);
    setBriefs(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  const statuses = useMemo(
    () => Array.from(new Set(briefs.map((b) => b.status))),
    [briefs]
  );

  const filteredBriefs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return briefs.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (b.title ?? '').toLowerCase().includes(q) ||
        (b.payload?.summary ?? '').toLowerCase().includes(q) ||
        (b.payload?.objective ?? '').toLowerCase().includes(q)
      );
    });
  }, [briefs, query, statusFilter]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus('Creating brief…');
    setLoading(true);
    const res = await fetch('/api/briefs', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Failed to create brief');
      setStatus('Failed to create brief');
      return;
    }
    setPrompt('');
    await load();
    setStatus('Brief created.');
  }

  return (
    <div className="space-y-8">
      <StatusLive message={status} />

      <header className="pal-enter">
        <p className="pal-eyebrow">Campaign planning</p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
          Briefs
        </h1>
        <p className="pal-muted mt-1 text-sm sm:text-base">
          Create, import, condense, and review marketing briefs.
        </p>
      </header>

      <section
        aria-labelledby="new-brief-heading"
        className="pal-card pal-enter p-5 sm:p-6"
        style={{ animationDelay: '60ms' }}
      >
        <h2 id="new-brief-heading" className="text-lg font-semibold text-[var(--pal-ink)] mb-3">
          New brief
        </h2>
        <form onSubmit={onCreate} aria-busy={loading} className="space-y-4">
          <div>
            <label
              htmlFor="prompt"
              className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
            >
              Describe the campaign or project in plain language
            </label>
            <textarea
              id="prompt"
              rows={3}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? 'brief-error' : undefined}
              placeholder="e.g. Promote our new website redesign package to local SMEs in South Africa over the next 4 weeks, focusing on lead form submissions."
              className="pal-input"
            />
            {error && (
              <p
                id="brief-error"
                role="alert"
                className="text-sm text-[var(--pal-danger-text)] mt-1.5"
              >
                {error}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-row sm:w-auto">
            <button
              type="submit"
              disabled={loading}
              className="pal-btn-primary pal-focus w-full sm:w-auto"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Drafting brief…
                </>
              ) : (
                'Create brief'
              )}
            </button>
            <ImportBriefDialog />
          </div>
        </form>
      </section>

      <section aria-labelledby="brief-list-heading" className="space-y-3">
        <h2 id="brief-list-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
          All briefs
        </h2>

        {listError && (
          <p
            role="alert"
            className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2"
          >
            {listError}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="brief-search" className="sr-only">
              Search briefs
            </label>
            <input
              id="brief-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, summary, or objective"
              className="pal-input"
            />
          </div>
          <div className="w-full sm:w-44">
            <label htmlFor="brief-status-filter" className="sr-only">
              Filter briefs by status
            </label>
            <select
              id="brief-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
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
          Showing {filteredBriefs.length} of {briefs.length} briefs
        </p>

        {briefs.length === 0 ? (
          <div className="pal-card p-6">
            <p className="pal-muted text-sm">No briefs yet.</p>
          </div>
        ) : filteredBriefs.length === 0 ? (
          <div className="pal-card p-6">
            <p className="pal-muted text-sm">No briefs match your filter.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {filteredBriefs.map((b, i) => (
              <li
                key={b.id}
                className="pal-enter"
                style={{ animationDelay: `${Math.min(i, 6) * 45}ms` }}
              >
                <Link
                  href={`/briefs/${b.id}`}
                  className="pal-card pal-card-interactive block p-4 sm:p-5 pal-focus"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="font-semibold text-[var(--pal-ink)]">{b.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <BriefCompletenessBadge brief={b} />
                      <span className="text-xs uppercase tracking-wide px-2 py-0.5 rounded pal-badge-draft">
                        {b.status}
                      </span>
                    </div>
                  </div>
                  {(b.payload?.summary || b.payload?.objective) && (
                    <p className="text-sm pal-muted mt-1.5 line-clamp-2">
                      {b.payload?.summary ?? b.payload?.objective}
                    </p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}