'use client';

import { useEffect, useState, use, useRef } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { CopyButton } from '@/components/copy-button';
import { StatusLive } from '@/components/status-live';
import { Skeleton } from '@/components/skeleton';
import { DeleteBriefButton } from '@/components/delete-brief-button';
import { EditBriefDialog } from '@/components/edit-brief-dialog';
import { BrandVoiceBadge } from '@/components/brand-voice-badge';
import { SearchMetaWarning } from '@/components/search-meta-warning';
import { QualityScorecard } from '@/components/quality-scorecard';
import { ContentPackSection } from '@/components/content-pack-section';
import { ExportResearchButtons } from '@/components/export-research-buttons';
import { BriefCompletenessBadge } from '@/components/brief-completeness-badge';
import { computeBriefCompleteness } from '@/lib/quality';
import {
  condensedBriefToText,
  downloadTextFile,
  outreachToText,
  researchToMarkdown,
  sanitizeFilename,
} from '@/lib/format';

type Artifact = {
  id: string;
  type: string;
  payload: any;
  status: string;
  requiresApproval: boolean;
  createdAt: string;
  brandVoiceCheck?: {
    passed: boolean;
    bannedPhrasesFound: string[];
    checkedAt: string;
  };
};

type Detail = {
  brief: { id: string; title: string; status: string; payload: any; version?: number };
  artifacts: Artifact[];
};

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === 'approved' || status === 'sent'
      ? 'pal-badge-approved'
      : status === 'rejected'
        ? 'pal-badge-rejected'
        : 'pal-badge-draft';
  return (
    <span
      className={`text-xs uppercase tracking-wide px-2 py-0.5 rounded font-semibold ${styles}`}
    >
      {status}
    </span>
  );
}

function BriefList({
  title,
  items,
  ordered = false,
}: {
  title: string;
  items?: string[] | null;
  ordered?: boolean;
}) {
  if (!items || items.length === 0) return null;
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide pal-muted">{title}</h3>
      {ordered ? (
        <ol className="list-decimal pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-ink)]">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ol>
      ) : (
        <ul className="list-disc pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-ink)]">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function BriefDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<Detail | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const focusTargetRef = useRef<string | null>(null);

  const [to, setTo] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [notes, setNotes] = useState('');

  async function load() {
    const res = await fetch(`/api/briefs/${id}`);
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!focusTargetRef.current) return;
    const el = document.getElementById(`artifact-${focusTargetRef.current}`);
    if (el) el.focus();
    focusTargetRef.current = null;
  }, [data]);

  async function runCondense() {
    setError(null);
    setStatus('Condensing brief…');
    setBusy('condense');
    const res = await fetch(`/api/briefs/${id}/condense`, { method: 'POST' });
    setBusy(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Condense failed');
      setStatus('Condense failed');
      return;
    }
    await load();
    setStatus('Brief condensed. New draft variant added.');
  }

  async function runRecommend() {
    setError(null);
    setStatus('Generating recommendations…');
    setBusy('recommend');
    const res = await fetch('/api/agents/recommend', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ briefId: id }),
    });
    setBusy(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Recommendation failed');
      setStatus('Recommendation failed');
      return;
    }
    await load();
    setStatus('Recommendations updated. New draft variant added.');
  }

  async function runOutreach(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus('Drafting outreach email…');
    setBusy('outreach');
    const res = await fetch('/api/agents/outreach', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ briefId: id, to, recipientName, notes }),
    });
    setBusy(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Outreach draft failed');
      setStatus('Outreach draft failed');
      return;
    }
    setTo('');
    setRecipientName('');
    setNotes('');
    await load();
    setStatus('Outreach draft created. It is waiting in Approvals.');
  }

  async function reviewVariant(artifactId: string, action: 'accept' | 'reject') {
    setError(null);
    setStatus(action === 'accept' ? 'Accepting variant…' : 'Rejecting variant…');
    setActingId(artifactId);
    focusTargetRef.current = artifactId;
    const res = await fetch(`/api/artifacts/${artifactId}/${action}`, {
      method: 'POST',
    });
    setActingId(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? `Failed to ${action} variant`);
      setStatus(`Failed to ${action} variant`);
      return;
    }
    await load();
    setStatus(
      action === 'accept'
        ? 'Variant accepted. Other variants in this group were removed.'
        : 'Variant rejected.'
    );
  }

  if (!data) {
    return (
      <div className="space-y-6" aria-busy="true">
        <span className="sr-only" role="status">
          Loading brief…
        </span>
        <Skeleton className="h-4 w-24" />
        <div className="flex flex-col sm:flex-row gap-4 justify-between">
          <div className="space-y-3 w-full max-w-xl">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-36" />
            <Skeleton className="h-10 w-44" />
          </div>
        </div>
        <div className="pal-card p-6 space-y-4">
          <Skeleton className="h-5 w-32" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const { brief, artifacts } = data;
  const condensed = artifacts.filter((a) => a.type === 'condensed_brief');
  const recommendations = artifacts.filter((a) => a.type === 'recommendation');
  const outreach = artifacts.filter((a) => a.type === 'outreach');
  const research = artifacts.filter((a) => a.type === 'research');
  const contentPacks = artifacts.filter((a) => a.type === 'content_pack');
  const p = brief.payload ?? {};
  const completeness = computeBriefCompleteness(brief);

  return (
    <div className="space-y-8">
      <StatusLive message={status} />

      <div>
        <Link
          href="/briefs"
          className="inline-flex items-center min-h-8 text-sm font-medium text-[var(--pal-muted)] hover:text-[var(--pal-ink)] pal-focus rounded"
        >
          ← All briefs
        </Link>
      </div>

      <header className="pal-enter flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="min-w-0">
          <p className="pal-eyebrow">Brief</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
            {brief.title}
          </h1>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span className="text-sm pal-muted">
              Status: {brief.status} · Version {brief.version ?? 1}
            </span>
            <BriefCompletenessBadge brief={brief} showMissing />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full lg:flex lg:flex-wrap lg:items-center lg:w-auto lg:justify-end">
          <button
            type="button"
            onClick={runCondense}
            disabled={!!busy}
            aria-busy={busy === 'condense'}
            className="pal-btn-primary pal-focus w-full lg:w-auto"
          >
            {busy === 'condense' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Condensing…
              </>
            ) : (
              'Condense brief'
            )}
          </button>

          <button
            type="button"
            onClick={runRecommend}
            disabled={!!busy}
            aria-busy={busy === 'recommend'}
            className="pal-btn-secondary pal-focus w-full lg:w-auto"
          >
            {busy === 'recommend' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Thinking…
              </>
            ) : (
              'Suggest next actions'
            )}
          </button>

          <EditBriefDialog brief={brief} onSaved={load} disabled={!!busy} />
          <DeleteBriefButton briefId={brief.id} briefTitle={brief.title} />
        </div>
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
        aria-labelledby="details-heading"
        className="pal-card pal-enter p-5 sm:p-6 space-y-5"
        style={{ animationDelay: '60ms' }}
      >
        <div>
          <h2 id="details-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
            Brief
          </h2>
          {p.summary && (
            <p className="text-sm text-[var(--pal-ink)] mt-2 leading-relaxed">{p.summary}</p>
          )}
        </div>

        {(p.coreMessage || p.callToAction) && (
          <div className="pal-card-muted p-4 space-y-3">
            {p.coreMessage && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                  Core message
                </h3>
                <p className="text-base font-semibold text-[var(--pal-ink)] mt-1">
                  {p.coreMessage}
                </p>
              </div>
            )}
            {p.callToAction && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                  Call to action
                </h3>
                <p className="text-sm text-[var(--pal-ink)] mt-1">{p.callToAction}</p>
              </div>
            )}
          </div>
        )}

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">
              Objective
            </dt>
            <dd className="mt-1 text-[var(--pal-ink)]">{p.objective}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">
              Audience
            </dt>
            <dd className="mt-1 text-[var(--pal-ink)]">{p.audience}</dd>
          </div>
          {p.offer && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">Offer</dt>
              <dd className="mt-1 text-[var(--pal-ink)]">{p.offer}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">KPI</dt>
            <dd className="mt-1 text-[var(--pal-ink)]">{p.kpi}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">
              Deadline
            </dt>
            <dd className="mt-1 text-[var(--pal-ink)]">{p.deadline ?? '—'}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">
              Channels
            </dt>
            <dd className="mt-1 text-[var(--pal-ink)]">
              {(p.channels ?? []).join(', ') || '—'}
            </dd>
          </div>
          {p.notes && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide pal-muted">Notes</dt>
              <dd className="mt-1 text-[var(--pal-ink)]">{p.notes}</dd>
            </div>
          )}
        </dl>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <BriefList title="Audience pain points" items={p.audiencePainPoints} />
          <BriefList title="Key messages" items={p.keyMessages} />
          <BriefList title="Differentiators" items={p.differentiators} />
          <BriefList title="Success metrics" items={p.successMetrics} />
          <BriefList title="Constraints" items={p.constraints} />
          <BriefList title="Risks / watch-outs" items={p.risks} />
        </div>

        {p.firstSteps && p.firstSteps.length > 0 && (
          <div className="pal-card-muted p-4">
            <BriefList title="First steps" items={p.firstSteps} ordered />
          </div>
        )}

        {completeness.missing.length > 0 && (
          <div className="pal-card-muted p-4 text-sm">
            <p className="font-semibold text-[var(--pal-ink)]">
              Strengthen this brief ({completeness.score}/100)
            </p>
            <p className="pal-muted mt-1">
              Missing or thin: {completeness.missing.join(', ')}. Use{' '}
              <strong>Edit brief</strong> to fill the gaps.
            </p>
          </div>
        )}
      </section>

      {((p.assumptions?.length ?? 0) > 0 || (p.openQuestions?.length ?? 0) > 0) && (
        <section
          aria-labelledby="assumptions-heading"
          className="pal-card-muted pal-enter p-5 sm:p-6 space-y-4"
          style={{ animationDelay: '90ms' }}
        >
          <h2
            id="assumptions-heading"
            className="text-lg font-semibold text-[var(--pal-ink)]"
          >
            Assumptions &amp; open questions
          </h2>

          <BriefList title="Assumptions" items={p.assumptions} />

          {p.openQuestions && p.openQuestions.length > 0 && (
            <div className="text-xs text-[var(--pal-warn-text)] bg-[var(--pal-warn-bg)] border border-[#f0d58c] rounded-lg px-3 py-2 space-y-1">
              <p className="font-semibold">Confirm these before launch</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {p.openQuestions.map((q: string, i: number) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="recommend-heading" className="space-y-3">
        <h2 id="recommend-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
          Recommended next actions
        </h2>

        {recommendations.length === 0 && (
          <div className="pal-card p-5">
            <p className="text-sm pal-muted">None yet. Click “Suggest next actions”.</p>
          </div>
        )}

        <AnimatePresence initial={false} mode="popLayout">
          {recommendations.map((a) => (
            <motion.article
              key={a.id}
              layout
              id={`artifact-${a.id}`}
              tabIndex={-1}
              aria-label={`Recommendation variant, status ${a.status}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.16 } }}
              transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
              className={`rounded-xl p-4 sm:p-5 space-y-3 border focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pal-ring)] ${
                a.status === 'rejected' ? 'pal-card-muted' : 'pal-card'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <StatusBadge status={a.status} />
                  <BrandVoiceBadge check={a.brandVoiceCheck} />
                  <span className="text-xs pal-muted">
                    {new Date(a.createdAt).toLocaleString()}
                  </span>
                </div>
                {a.status === 'draft' && (
                  <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:items-center sm:w-auto">
                    <button
                      type="button"
                      onClick={() => reviewVariant(a.id, 'accept')}
                      disabled={actingId === a.id}
                      className="pal-btn-compact pal-btn-primary pal-focus w-full sm:w-auto"
                    >
                      {actingId === a.id ? 'Working…' : 'Accept variant'}
                    </button>
                    <button
                      type="button"
                      onClick={() => reviewVariant(a.id, 'reject')}
                      disabled={actingId === a.id}
                      className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
              <QualityScorecard
                type="recommendation"
                payload={a.payload}
                brandVoiceCheck={a.brandVoiceCheck}
              />
              <p className="text-sm text-[var(--pal-ink)]">{a.payload.summary}</p>
              <ul className="space-y-2">
                {(a.payload.actions ?? []).map((act: any, i: number) => (
                  <li
                    key={i}
                    className="border-t border-[var(--pal-border)] pt-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--pal-ink)]">
                        {act.title}
                      </span>
                      <span className="text-xs uppercase tracking-wide px-2 py-0.5 rounded bg-[var(--pal-neutral-soft)] text-[#334155]">
                        {act.priority}
                      </span>
                      <span className="text-xs pal-muted">{act.actionType}</span>
                    </div>
                    <p className="pal-muted mt-1">{act.rationale}</p>
                  </li>
                ))}
              </ul>
            </motion.article>
          ))}
        </AnimatePresence>
      </section>

      <section aria-labelledby="outreach-heading" className="space-y-4">
        <h2 id="outreach-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
          Draft outreach
        </h2>

        <form
          onSubmit={runOutreach}
          aria-busy={busy === 'outreach'}
          className="pal-card p-5 sm:p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="to"
                className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
              >
                Recipient email
              </label>
              <input
                id="to"
                type="email"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="pal-input"
              />
            </div>
            <div>
              <label
                htmlFor="rname"
                className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
              >
                Recipient name (optional)
              </label>
              <input
                id="rname"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="pal-input"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="notes"
              className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
            >
              Context / notes (optional)
            </label>
            <textarea
              id="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="pal-input"
            />
          </div>
          <button
            type="submit"
            disabled={!!busy}
            className="w-full sm:w-auto pal-btn-secondary pal-focus"
          >
            {busy === 'outreach' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Drafting…
              </>
            ) : (
              'Draft outreach'
            )}
          </button>
          <p className="text-xs pal-muted">
            Drafts are not sent automatically. Edit, add CC, and approve them on the{' '}
            <Link href="/approvals" className="pal-link">
              Approvals
            </Link>{' '}
            page.
          </p>
        </form>

        {outreach.length === 0 ? (
          <p className="text-sm pal-muted">No outreach drafts yet.</p>
        ) : (
          <AnimatePresence initial={false}>
            {outreach.map((a) => (
              <motion.article
                key={a.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
                className="pal-card p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--pal-ink)] break-words">
                    {a.payload.subject}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={a.status} />
                    <BrandVoiceBadge check={a.brandVoiceCheck} />
                    <CopyButton
                      text={outreachToText(a.payload)}
                      label="Copy email"
                      copiedLabel="Copied email"
                    />
                  </div>
                </div>

                <QualityScorecard
                  type="outreach"
                  payload={a.payload}
                  brandVoiceCheck={a.brandVoiceCheck}
                />

                <p className="text-xs pal-muted">To: {a.payload.to}</p>

                {Array.isArray(a.payload.cc) && a.payload.cc.length > 0 && (
                  <p className="text-xs pal-muted">Cc: {a.payload.cc.join(', ')}</p>
                )}

                {a.status === 'sent' && a.payload.sentAt && (
                  <p className="text-xs pal-muted">
                    Sent {new Date(a.payload.sentAt).toLocaleString()}
                    {a.payload.messageId ? ` · ${a.payload.messageId}` : ''}
                  </p>
                )}

                <pre className="text-sm whitespace-pre-wrap break-words font-sans text-[var(--pal-ink)] bg-[var(--pal-paper)] border border-[var(--pal-border)] rounded-lg p-3.5">
                  {a.payload.body}
                </pre>

                <p className="text-xs pal-muted">Why: {a.payload.rationale}</p>

                {a.status === 'draft' && (
                  <p className="text-xs pal-muted">
                    Edit, add CC, or send on the{' '}
                    <Link href="/approvals" className="pal-link">
                      Approvals
                    </Link>{' '}
                    page.
                  </p>
                )}
              </motion.article>
            ))}
          </AnimatePresence>
        )}
      </section>

      <ContentPackSection
        briefId={brief.id}
        packs={contentPacks as any}
        onReload={load}
        disabled={!!busy}
      />

      <section aria-labelledby="brief-research-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="brief-research-heading"
            className="text-lg font-semibold text-[var(--pal-ink)]"
          >
            Linked research
          </h2>
          <Link
            href={`/research?briefId=${brief.id}`}
            className="pal-link text-sm pal-focus rounded"
          >
            Run research →
          </Link>
        </div>

        {research.length === 0 ? (
          <div className="pal-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm pal-muted">
              No competitor research linked to this brief yet. Run a competitor study
              from the Research tab to attach a source-cited document.
            </p>
            <Link
              href={`/research?briefId=${brief.id}`}
              className="pal-btn-secondary pal-focus w-full sm:w-auto"
            >
              Run research
            </Link>
          </div>
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {research.map((a) => {
              const rp = a.payload ?? {};
              const markdown = researchToMarkdown(rp);
              const filename = `${sanitizeFilename(rp.competitor || rp.title || 'research')}.md`;
              const docTitle = rp.title ?? rp.competitor ?? 'Research document';

              return (
                <motion.article
                  key={a.id}
                  layout
                  id={`artifact-${a.id}`}
                  tabIndex={-1}
                  aria-label={`Linked research variant, status ${a.status}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.16 } }}
                  transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
                  className={`rounded-xl p-4 sm:p-5 space-y-3 border focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pal-ring)] ${
                    a.status === 'rejected' ? 'pal-card-muted' : 'pal-card'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusBadge status={a.status} />
                      <BrandVoiceBadge check={a.brandVoiceCheck} />
                      <span className="text-xs pal-muted">
                        {new Date(a.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:items-center sm:w-auto">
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
                      <ExportResearchButtons payload={rp} />
                    </div>
                  </div>

                  <h3 className="text-base sm:text-lg font-semibold text-[var(--pal-ink)] break-words">
                    {docTitle}
                  </h3>

                  <QualityScorecard
                    type="research"
                    payload={rp}
                    brandVoiceCheck={a.brandVoiceCheck}
                  />

                  <SearchMetaWarning meta={rp.searchMeta} />

                  {rp.overview && (
                    <p className="text-sm text-[var(--pal-ink)] leading-relaxed">{rp.overview}</p>
                  )}

                  {rp.positioning && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                        Positioning
                      </h4>
                      <p className="text-sm text-[var(--pal-ink)] mt-1 leading-relaxed">
                        {rp.positioning}
                      </p>
                    </div>
                  )}

                  {rp.opportunitiesForPalisson && rp.opportunitiesForPalisson.length > 0 && (
                    <div className="bg-[var(--pal-brand-soft)] border border-[#bfe0d8] rounded-lg p-3.5">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--pal-brand-ink)]">
                        Opportunities for Palisson Tech &amp; Media
                      </h4>
                      <ul className="list-disc pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-brand-ink)]">
                        {rp.opportunitiesForPalisson.map((o: string, i: number) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rp.recommendedActions && rp.recommendedActions.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                        Recommended actions
                      </h4>
                      <ul className="list-disc pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-ink)]">
                        {rp.recommendedActions.map((o: string, i: number) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rp.sources && rp.sources.length > 0 && (
                    <div className="border-t border-[var(--pal-border)] pt-3">
                      <h4 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                        Sources
                      </h4>
                      <ol className="list-decimal pl-5 text-sm mt-1.5 space-y-1">
                        {rp.sources.map((s: { title?: string; url: string }, i: number) => (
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

                  <p className="text-xs pal-muted pt-1">
                    Manage variants, accept/reject, or delete on the{' '}
                    <Link href="/research" className="pal-link">
                      Research
                    </Link>{' '}
                    page.
                  </p>
                </motion.article>
              );
            })}
          </AnimatePresence>
        )}
      </section>

      <section aria-labelledby="condensed-heading" className="space-y-3">
        <h2 id="condensed-heading" className="text-lg font-semibold text-[var(--pal-ink)]">
          Condensed versions
        </h2>
        {condensed.length === 0 && <p className="text-sm pal-muted">None yet.</p>}

        <AnimatePresence initial={false} mode="popLayout">
          {condensed.map((a) => (
            <motion.article
              key={a.id}
              layout
              id={`artifact-${a.id}`}
              tabIndex={-1}
              aria-label={`Condensed brief variant, status ${a.status}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.16 } }}
              transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
              className={`rounded-xl p-4 sm:p-5 space-y-3 border focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pal-ring)] ${
                a.status === 'rejected' ? 'pal-card-muted' : 'pal-card'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <StatusBadge status={a.status} />
                  <BrandVoiceBadge check={a.brandVoiceCheck} />
                  <span className="text-xs pal-muted">
                    {new Date(a.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-wrap sm:items-center sm:w-auto">
                  {a.status === 'draft' && (
                    <>
                      <button
                        type="button"
                        onClick={() => reviewVariant(a.id, 'accept')}
                        disabled={actingId === a.id}
                        className="pal-btn-compact pal-btn-primary pal-focus w-full sm:w-auto"
                      >
                        {actingId === a.id ? 'Working…' : 'Accept variant'}
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewVariant(a.id, 'reject')}
                        disabled={actingId === a.id}
                        className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  <div className="col-span-2 sm:contents">
                    <CopyButton
                      text={condensedBriefToText(a.payload)}
                      label="Copy summary"
                      copiedLabel="Copied summary"
                      fullWidth
                    />
                  </div>
                </div>
              </div>
              <QualityScorecard
                type="condensed_brief"
                payload={a.payload}
                brandVoiceCheck={a.brandVoiceCheck}
              />
              <p className="text-sm text-[var(--pal-ink)]">{a.payload.summary}</p>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide pal-muted">
                  Key points
                </h3>
                <ul className="list-disc pl-5 text-sm mt-1.5 space-y-1 text-[var(--pal-ink)]">
                  {(a.payload.keyPoints ?? []).map((pt: string, i: number) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
              <p className="text-sm text-[var(--pal-ink)]">
                <span className="pal-muted font-medium">Recommended focus:</span>{' '}
                {a.payload.recommendedFocus}
              </p>
            </motion.article>
          ))}
        </AnimatePresence>
      </section>
    </div>
  );
}