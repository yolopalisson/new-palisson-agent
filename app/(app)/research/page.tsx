'use client';

import { useEffect, useState } from 'react';
import { CopyButton } from '@/components/copy-button';
import { downloadTextFile, researchToMarkdown, sanitizeFilename } from '@/lib/format';

type BriefOption = { id: string; title: string };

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
      ? 'bg-emerald-50 text-emerald-800'
      : status === 'rejected'
        ? 'bg-red-50 text-red-700'
        : 'bg-neutral-100 text-neutral-700';
  return (
    <span className={`text-xs uppercase tracking-wide px-2 py-0.5 rounded font-medium ${styles}`}>
      {status}
    </span>
  );
}

export default function ResearchPage() {
  const [competitor, setCompetitor] = useState('');
  const [focus, setFocus] = useState('');
  const [briefId, setBriefId] = useState('');
  const [briefs, setBriefs] = useState<BriefOption[]>([]);
  const [items, setItems] = useState<ResearchArtifact[]>([]);
  const [loading, setLoading] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadResearch() {
    const res = await fetch('/api/research');
    if (res.ok) {
      setItems(await res.json());
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? `Failed to load research (${res.status})`);
    }
  }

  async function loadBriefs() {
    const res = await fetch('/api/briefs');
    if (res.ok) {
      const rows = await res.json();
      setBriefs(rows.map((r: any) => ({ id: r.id, title: r.title })));
    }
  }

  useEffect(() => {
    loadResearch();
    loadBriefs();
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch('/api/agents/research', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        competitor,
        focus: focus || undefined,
        briefId: briefId || undefined,
      }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Research failed');
      return;
    }
    const created = await res.json();
    setItems((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
    setCompetitor('');
    setFocus('');
    setBriefId('');
    await loadResearch();
  }

  async function reviewVariant(artifactId: string, action: 'accept' | 'reject') {
    setError(null);
    setActingId(artifactId);
    const res = await fetch(`/api/artifacts/${artifactId}/${action}`, { method: 'POST' });
    setActingId(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? `Failed to ${action} variant`);
      return;
    }
    await loadResearch();
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Competitor research</h1>
        <p className="text-neutral-600 mt-1">
          Run open-web research and produce a source-cited briefing document.
        </p>
      </header>

      <section aria-labelledby="run-research-heading" className="bg-white border border-neutral-200 rounded-xl p-5">
        <h2 id="run-research-heading" className="text-lg font-semibold mb-3">New research document</h2>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="competitor" className="block text-sm font-medium text-neutral-800 mb-1">
                Competitor name
              </label>
              <input
                id="competitor"
                type="text"
                required
                value={competitor}
                onChange={(e) => setCompetitor(e.target.value)}
                placeholder="e.g. Local web studio or agency name"
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900"
              />
            </div>

            <div>
              <label htmlFor="focus" className="block text-sm font-medium text-neutral-800 mb-1">
                Focus area (optional)
              </label>
              <input
                id="focus"
                type="text"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="e.g. pricing, e-commerce offerings, SEO positioning"
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="brief" className="block text-sm font-medium text-neutral-800 mb-1">
              Link to a brief (optional)
            </label>
            <select
              id="brief"
              value={briefId}
              onChange={(e) => setBriefId(e.target.value)}
              className="w-full max-w-md px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
            >
              <option value="">None</option>
              {briefs.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-neutral-900 text-white rounded-lg font-medium hover:bg-neutral-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
          >
            {loading ? 'Researching…' : 'Run research'}
          </button>
        </form>
      </section>

      <section aria-labelledby="documents-heading" className="space-y-4">
        <h2 id="documents-heading" className="text-lg font-semibold">Research documents</h2>

        {items.length === 0 ? (
          <p className="text-sm text-neutral-500">No research documents yet.</p>
        ) : (
          items.map((item) => {
            const p = item.payload ?? {};
            const markdown = researchToMarkdown(p);
            const filename = `${sanitizeFilename(p.competitor || p.title || 'research')}.md`;

            return (
              <article
                key={item.id}
                className={`bg-white border border-neutral-200 rounded-xl p-5 space-y-4 ${item.status === 'rejected' ? 'opacity-60' : ''}`}
              >
                <header className="border-b border-neutral-100 pb-3 flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusBadge status={item.status} />
                      <h3 className="text-xl font-semibold">{p.title ?? p.competitor ?? 'Research document'}</h3>
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">
                      Generated {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.status === 'draft' && (
                      <>
                        <button
                          type="button"
                          onClick={() => reviewVariant(item.id, 'accept')}
                          disabled={actingId === item.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 text-white rounded-lg text-xs font-medium hover:bg-neutral-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-1"
                        >
                          {actingId === item.id ? 'Working…' : 'Accept variant'}
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewVariant(item.id, 'reject')}
                          disabled={actingId === item.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-300 bg-white rounded-lg text-xs font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-1"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    <CopyButton text={markdown} label="Copy Markdown" copiedLabel="Copied Markdown" />
                    <button
                      type="button"
                      onClick={() => downloadTextFile(filename, markdown)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-300 bg-white rounded-lg text-xs font-medium text-neutral-800 hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-1"
                    >
                      Download .md
                    </button>
                  </div>
                </header>

                {p.overview && (
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wide text-neutral-500">Overview</h4>
                    <p className="text-sm text-neutral-800 mt-1">{p.overview}</p>
                  </div>
                )}

                {p.positioning && (
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wide text-neutral-500">Positioning</h4>
                    <p className="text-sm text-neutral-800 mt-1">{p.positioning}</p>
                  </div>
                )}

                {p.offerings && p.offerings.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wide text-neutral-500">Offerings</h4>
                    <ul className="list-disc pl-5 text-sm mt-1 space-y-1">
                      {p.offerings.map((o, i) => (
                        <li key={i}>
                          <span className="font-medium">{o.name}:</span> {o.description}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {p.strengths && p.strengths.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wide text-neutral-500">Strengths</h4>
                    <ul className="list-disc pl-5 text-sm mt-1 space-y-1">
                      {p.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {p.opportunitiesForPalisson && p.opportunitiesForPalisson.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                      Opportunities for Palisson Tech & Media
                    </h4>
                    <ul className="list-disc pl-5 text-sm mt-1 space-y-1">
                      {p.opportunitiesForPalisson.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {p.recommendedActions && p.recommendedActions.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                      Recommended actions
                    </h4>
                    <ul className="list-disc pl-5 text-sm mt-1 space-y-1">
                      {p.recommendedActions.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {p.sources && p.sources.length > 0 && (
                  <div className="border-t border-neutral-100 pt-3">
                    <h4 className="text-xs font-medium uppercase tracking-wide text-neutral-500">Sources</h4>
                    <ol className="list-decimal pl-5 text-sm mt-1 space-y-1">
                      {p.sources.map((s, i) => (
                        <li key={i}>
                          <a
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-neutral-900 underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded"
                          >
                            {s.title || s.url}
                          </a>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}