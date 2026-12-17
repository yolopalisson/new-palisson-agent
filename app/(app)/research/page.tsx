'use client';

import { useEffect, useMemo, useState, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { CopyButton } from '@/components/copy-button';
import { DeleteResearchButton } from '@/components/delete-research-button';
import { BrandVoiceBadge } from '@/components/brand-voice-badge';
import { SearchMetaWarning } from '@/components/search-meta-warning';
import { CompareResearchDialog } from '@/components/compare-research-dialog';
import { QualityScorecard } from '@/components/quality-scorecard';
import { StatusLive } from '@/components/status-live';
import { downloadTextFile, researchToMarkdown, sanitizeFilename } from '@/lib/format';

type BriefOption = { id: string; title: string };

type ResearchArtifact = {
  id: string;
  createdAt: string;
  status: string;
  brandVoiceCheck?: {
    passed: boolean;
    bannedPhrasesFound: string[];
    checkedAt: string;
  };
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
    searchMeta?: {
      totalQueries: number;
      succeeded: number;
      failed: number;
      failedQueries?: { query: string; error: string }[];
    };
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

function groupKey(item: ResearchArtifact): string {
  const p = item.payload ?? {};
  const competitor = (p.competitor ?? '').trim().toLowerCase();
  const title = (p.title ?? '').trim().toLowerCase();
  return competitor || title || item.id;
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
  const [status, setStatus] = useState('');
  const focusTargetRef = useRef<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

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
    const params = new URLSearchParams(window.location.search);
    const preselected = params.get('briefId');
    if (preselected) setBriefId(preselected);
  }, []);

  useEffect(() => {
    if (!focusTargetRef.current) return;
    const el = document.getElementById(`research-${focusTargetRef.current}`);
    if (el) el.focus();
    focusTargetRef.current = null;
  }, [items]);

  const statuses = useMemo(
    () => Array.from(new Set(items.map((i) => i.status))),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const p = item.payload ?? {};
      return (
        (p.competitor ?? '').toLowerCase().includes(q) ||
        (p.title ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, query, statusFilter]);

  const variantsByGroup = useMemo(() => {
    const map = new Map<string, ResearchArtifact[]>();
    for (const item of items) {
      const key = groupKey(item);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [items]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus('Running competitor research…');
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
      setStatus('Research failed');
      return;
    }
    const created = await res.json();
    setItems((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
    setCompetitor('');
    setFocus('');
    setBriefId('');
    await loadResearch();
    setStatus('Research document created.');
  }

  async function reviewVariant(artifactId: string, action: 'accept' | 'reject') {
    setError(null);
    setStatus(action === 'accept' ? 'Accepting research variant…' : 'Rejecting research variant…');
    setActingId(artifactId);
    focusTargetRef.current = artifactId;
    const res = await fetch(`/api/artifacts/${artifactId}/${action}`, { method: 'POST' });
    setActingId(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? `Failed to ${action} variant`);
      setStatus(`Failed to ${action} variant`);
      return;
    }
    await loadResearch();
    setStatus(
      action === 'accept'
        ? 'Research variant accepted. Other variants were removed.'
        : 'Research variant rejected.'
    );
  }

  function handleDeleted(deletedId: string) {
    setItems((prev) => prev.filter((item) => item.id !== deletedId));
  }

  return (
    <div className="space-y-8">
      <StatusLive message={status} />

      <header className="pal-enter">
        <p className="pal-eyebrow">Market intelligence</p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
          Competitor research
        </h1>
        <p className="pal-muted mt-1 text-sm sm:text-base">
          Run open-web research and produce a source-cited briefing document.
        </p>
      </header>

      <section
        aria-labelledby="run-research-heading"
        className="pal-card pal-enter p-5 sm:p-6"
        style={{ animationDelay: '60ms' }}
      >
        <h2 id="run-research-heading" className="text-lg font-semibold text-[var(--pal-ink)] mb-4">
          New research document
        </h2>
        <form onSubmit={onSubmit} aria-busy={loading} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="competitor" className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5">
                Competitor name
              </label>
              <input
                id="competitor"
                type="text"
                required
                value={competitor}
                onChange={(e) => setCompetitor(e.target.value)}
                placeholder="e.g. Local web studio or agency name"
                className="pal-input"
              />
            </div>

            <div>
              <label htmlFor="focus" className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5">
                Focus area (optional)
              </label>
              <input
                id="focus"
                type="text"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="e.g. pricing, e-commerce offerings, SEO positioning"
                className="pal-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="brief" className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5">
              Link to a brief (optional)
            </label>
            <select
              id="brief"
              value={briefId}
              onChange={(e) => setBriefId(e.target.value)}
              className="pal-input sm:max-w-md"
            >
              <option value="">None</option>
              {briefs.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          </div>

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
            disabled={loading}
            className="w-full sm:w-auto pal-btn-primary pal-focus"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Researching…
              </>
            ) : (
              'Run research'
            )}
          </button>
        </form>
      </section>

      <section aria-labelledby="documents-heading" className="space-y-4">
        <h2 id="documents-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
          Research documents
        </h2>

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="research-search" className="sr-only">
              Search research documents
            </label>
            <input
              id="research-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search competitor or title"
              className="pal-input"
            />
          </div>
          <div className="w-full sm:w-44">
            <label htmlFor="research-status-filter" className="sr-only">
              Filter research by status
            </label>
            <select
              id="research-status-filter"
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
          Showing {filteredItems.length} of {items.length} documents
        </p>

        {items.length === 0 ? (
          <div className="pal-card p-6">
            <p className="text-sm pal-muted">No research documents yet.</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="pal-card p-6">
            <p className="text-sm pal-muted">No research documents match your filter.</p>
          </div>
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {filteredItems.map((item) => {
              const p = item.payload ?? {};
              const markdown = researchToMarkdown(p);
              const filename = `${sanitizeFilename(p.competitor || p.title || 'research')}.md`;
              const docTitle = p.title ?? p.competitor ?? 'Research document';
              const groupVariants = variantsByGroup.get(groupKey(item)) ?? [item];
              const hasCompare = groupVariants.length > 1;
              const isDraft = item.status === 'draft';

              const toolbarCount =
                (isDraft ? 2 : 0) + (hasCompare ? 1 : 0) + 3;
              const deleteFullWidth = toolbarCount % 2 === 1;

              return (
                <motion.article
                  key={item.id}
                  layout
                  id={`research-${item.id}`}
                  tabIndex={-1}
                  aria-label={`Research document variant, status ${item.status}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.18 } }}
                  transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
                  className={`rounded-xl p-4 sm:p-6 space-y-4 border focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pal-ring)] ${
                    item.status === 'rejected' ? 'pal-card-muted' : 'pal-card'
                  }`}
                >
                  <header className="border-b border-[var(--pal-border)] pb-4 flex flex-col gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge status={item.status} />
                        <BrandVoiceBadge check={item.brandVoiceCheck} />
                        <h3 className="text-lg sm:text-xl font-semibold text-[var(--pal-ink)] break-words">
                          {docTitle}
                        </h3>
                      </div>
                      <p className="text-xs pal-muted mt-1">
                        Generated {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-wrap sm:items-center">
                      {isDraft && (
                        <>
                          <button
                            type="button"
                            onClick={() => reviewVariant(item.id, 'accept')}
                            disabled={actingId === item.id}
                            className="pal-btn-compact pal-btn-primary pal-focus w-full sm:w-auto"
                          >
                            {actingId === item.id ? 'Working…' : 'Accept variant'}
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewVariant(item.id, 'reject')}
                            disabled={actingId === item.id}
                            className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
                          >
                            Reject
                          </button>
                        </>
                      )}

                      {hasCompare && (
                        <CompareResearchDialog
                          variants={groupVariants}
                          initialId={item.id}
                        />
                      )}

                      <CopyButton
                        text={markdown}
                        label="Copy Markdown"
                        copiedLabel="Copied Markdown"
                        fullWidth
                      />
                      <button
                        type="button"
                        onClick={() => downloadTextFile(filename, markdown)}
                        className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
                      >
                        Download .md
                      </button>

                      <div className={deleteFullWidth ? 'col-span-2 sm:contents' : 'sm:contents'}>
                        <DeleteResearchButton
                          artifactId={item.id}
                          title={docTitle}
                          onDeleted={handleDeleted}
                        />
                      </div>
                    </div>
                  </header>

                  <QualityScorecard
                    type="research"
                    payload={p}
                    brandVoiceCheck={item.brandVoiceCheck}
                  />

                  <SearchMetaWarning meta={p.searchMeta} />

                  {p.overview && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">Overview</h4>
                      <p className="text-sm text-[var(--pal-ink)] mt-1 leading-relaxed">{p.overview}</p>
                    </div>
                  )}

                  {p.positioning && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">Positioning</h4>
                      <p className="text-sm text-[var(--pal-ink)] mt-1 leading-relaxed">{p.positioning}</p>
                    </div>
                  )}

                  {p.offerings && p.offerings.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">Offerings</h4>
                      <ul className="list-disc pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-ink)]">
                        {p.offerings.map((o, i) => (
                          <li key={i}>
                            <span className="font-semibold">{o.name}:</span> {o.description}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {p.strengths && p.strengths.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">Strengths</h4>
                      <ul className="list-disc pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-ink)]">
                        {p.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {p.opportunitiesForPalisson && p.opportunitiesForPalisson.length > 0 && (
                    <div className="bg-[var(--pal-brand-soft)] border border-[#bfe0d8] rounded-lg p-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--pal-brand-ink)]">
                        Opportunities for Palisson Tech &amp; Media
                      </h4>
                      <ul className="list-disc pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-brand-ink)]">
                        {p.opportunitiesForPalisson.map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {p.recommendedActions && p.recommendedActions.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                        Recommended actions
                      </h4>
                      <ul className="list-disc pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-ink)]">
                        {p.recommendedActions.map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {p.sources && p.sources.length > 0 && (
                    <div className="border-t border-[var(--pal-border)] pt-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">Sources</h4>
                      <ol className="list-decimal pl-5 text-sm mt-1.5 space-y-1.5">
                        {p.sources.map((s, i) => (
                          <li key={i} className="break-words">
                            <a
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="pal-link pal-focus rounded break-words"
                            >
                              {s.title || s.url}
                              <span className="sr-only"> (opens in new tab)</span>
                            </a>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </motion.article>
              );
            })}
          </AnimatePresence>
        )}
      </section>
    </div>
  );
}