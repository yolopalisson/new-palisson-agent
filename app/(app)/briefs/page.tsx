'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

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

  async function load() {
    const res = await fetch('/api/briefs');
    if (res.ok) setBriefs(await res.json());
  }

  useEffect(() => { load(); }, []);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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
      return;
    }
    setPrompt('');
    await load();
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Briefs</h1>
        <p className="text-neutral-600 mt-1">Create, read, and condense marketing briefs.</p>
      </header>

      <section aria-labelledby="new-brief-heading" className="bg-white border border-neutral-200 rounded-xl p-5">
        <h2 id="new-brief-heading" className="text-lg font-semibold mb-3">New brief</h2>
        <form onSubmit={onCreate} className="space-y-3">
          <label htmlFor="prompt" className="block text-sm font-medium text-neutral-800">
            Describe the campaign or project in plain language
          </label>
          <textarea
            id="prompt"
            rows={3}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Promote our new website redesign package to local SMEs in South Africa over the next 4 weeks, focusing on lead form submissions."
            className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-neutral-900 text-white rounded-lg font-medium hover:bg-neutral-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
          >
            {loading ? 'Drafting brief…' : 'Create brief'}
          </button>
        </form>
      </section>

      <section aria-labelledby="brief-list-heading">
        <h2 id="brief-list-heading" className="text-lg font-semibold mb-3">All briefs</h2>
        {briefs.length === 0 ? (
          <p className="text-neutral-500 text-sm">No briefs yet.</p>
        ) : (
          <ul className="space-y-3">
            {briefs.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/briefs/${b.id}`}
                  className="block bg-white border border-neutral-200 rounded-xl p-4 hover:border-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-medium">{b.title}</span>
                    <span className="text-xs uppercase tracking-wide text-neutral-500">{b.status}</span>
                  </div>
                  {b.payload?.objective && (
                    <p className="text-sm text-neutral-600 mt-1 line-clamp-2">{b.payload.objective}</p>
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