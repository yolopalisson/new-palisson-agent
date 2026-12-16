'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { StatusLive } from '@/components/status-live';

type BriefRow = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  payload: { objective?: string };
};

export default function BriefsPage() {
  const [briefs, setBriefs] = useState<BriefRow[]>([]);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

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
          Create, read, condense, and review marketing briefs.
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
          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto pal-btn-primary pal-focus"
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
        </form>
      </section>

      <section aria-labelledby="brief-list-heading">
        <h2 id="brief-list-heading" className="text-lg font-semibold text-[var(--pal-ink)] mb-3">
          All briefs
        </h2>

        {listError && (
          <p
            role="alert"
            className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2 mb-3"
          >
            {listError}
          </p>
        )}

        {briefs.length === 0 ? (
          <div className="pal-card p-6">
            <p className="pal-muted text-sm">No briefs yet.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {briefs.map((b, i) => (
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
                    <span className="text-xs uppercase tracking-wide px-2 py-0.5 rounded pal-badge-draft shrink-0">
                      {b.status}
                    </span>
                  </div>
                  {b.payload?.objective && (
                    <p className="text-sm pal-muted mt-1.5 line-clamp-2">{b.payload.objective}</p>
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