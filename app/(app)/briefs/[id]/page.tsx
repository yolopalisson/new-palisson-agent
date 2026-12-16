'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { CopyButton } from '@/components/copy-button';
import { condensedBriefToText, outreachToText } from '@/lib/format';

type Artifact = {
  id: string;
  type: string;
  payload: any;
  status: string;
  requiresApproval: boolean;
  createdAt: string;
};

type Detail = {
  brief: { id: string; title: string; status: string; payload: any };
  artifacts: Artifact[];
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

export default function BriefDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<Detail | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [to, setTo] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [notes, setNotes] = useState('');

  async function load() {
    const res = await fetch(`/api/briefs/${id}`);
    if (res.ok) setData(await res.json());
  }

  useEffect(() => { load(); }, [id]);

  async function runCondense() {
    setError(null); setBusy('condense');
    const res = await fetch(`/api/briefs/${id}/condense`, { method: 'POST' });
    setBusy(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Condense failed'); return;
    }
    await load();
  }

  async function runRecommend() {
    setError(null); setBusy('recommend');
    const res = await fetch('/api/agents/recommend', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ briefId: id }),
    });
    setBusy(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Recommendation failed'); return;
    }
    await load();
  }

  async function runOutreach(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setBusy('outreach');
    const res = await fetch('/api/agents/outreach', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ briefId: id, to, recipientName, notes }),
    });
    setBusy(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Outreach draft failed'); return;
    }
    setTo(''); setRecipientName(''); setNotes('');
    await load();
  }

  async function reviewVariant(artifactId: string, action: 'accept' | 'reject') {
    setError(null);
    setActingId(artifactId);
    const res = await fetch(`/api/artifacts/${artifactId}/${action}`, { method: 'POST' });
    setActingId(null);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? `Failed to ${action} variant`);
      return;
    }
    await load();
  }

  if (!data) return <p className="text-neutral-500">Loading…</p>;
  const { brief, artifacts } = data;
  const condensed = artifacts.filter((a) => a.type === 'condensed_brief');
  const recommendations = artifacts.filter((a) => a.type === 'recommendation');
  const outreach = artifacts.filter((a) => a.type === 'outreach');

  return (
    <div className="space-y-8">
      <div>
        <Link href="/briefs" className="text-sm text-neutral-600 hover:text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded">
          ← All briefs
        </Link>
      </div>

      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{brief.title}</h1>
          <p className="text-sm text-neutral-500 mt-1">Status: {brief.status}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={runCondense}
            disabled={!!busy}
            className="px-4 py-2 bg-neutral-900 text-white rounded-lg font-medium hover:bg-neutral-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
          >
            {busy === 'condense' ? 'Condensing…' : 'Condense brief'}
          </button>
          <button
            type="button"
            onClick={runRecommend}
            disabled={!!busy}
            className="px-4 py-2 border border-neutral-300 bg-white rounded-lg font-medium hover:bg-neutral-50 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900"
          >
            {busy === 'recommend' ? 'Thinking…' : 'Suggest next actions'}
          </button>
        </div>
      </header>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <section aria-labelledby="details-heading" className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
        <h2 id="details-heading" className="text-lg font-semibold">Brief details</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div><dt className="text-neutral-500">Objective</dt><dd className="mt-0.5">{brief.payload.objective}</dd></div>
          <div><dt className="text-neutral-500">Audience</dt><dd className="mt-0.5">{brief.payload.audience}</dd></div>
          <div><dt className="text-neutral-500">KPI</dt><dd className="mt-0.5">{brief.payload.kpi}</dd></div>
          <div><dt className="text-neutral-500">Deadline</dt><dd className="mt-0.5">{brief.payload.deadline ?? '—'}</dd></div>
          <div><dt className="text-neutral-500">Channels</dt><dd className="mt-0.5">{(brief.payload.channels ?? []).join(', ') || '—'}</dd></div>
          <div><dt className="text-neutral-500">Constraints</dt><dd className="mt-0.5">{(brief.payload.constraints ?? []).join('; ') || '—'}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="recommend-heading" className="space-y-3">
        <h2 id="recommend-heading" className="text-lg font-semibold">Recommended next actions</h2>
        {recommendations.length === 0 && (
          <p className="text-sm text-neutral-500">None yet. Click “Suggest next actions”.</p>
        )}
        {recommendations.map((a) => (
          <article
            key={a.id}
            className={`bg-white border border-neutral-200 rounded-xl p-5 space-y-3 ${a.status === 'rejected' ? 'opacity-60' : ''}`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <StatusBadge status={a.status} />
                <span className="text-xs text-neutral-500">{new Date(a.createdAt).toLocaleString()}</span>
              </div>
              {a.status === 'draft' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => reviewVariant(a.id, 'accept')}
                    disabled={actingId === a.id}
                    className="px-3 py-1.5 bg-neutral-900 text-white rounded-lg text-xs font-medium hover:bg-neutral-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-1"
                  >
                    {actingId === a.id ? 'Working…' : 'Accept variant'}
                  </button>
                  <button
                    type="button"
                    onClick={() => reviewVariant(a.id, 'reject')}
                    disabled={actingId === a.id}
                    className="px-3 py-1.5 border border-neutral-300 bg-white rounded-lg text-xs font-medium hover:bg-neutral-50 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-1"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
            <p className="text-sm text-neutral-700">{a.payload.summary}</p>
            <ul className="space-y-2">
              {(a.payload.actions ?? []).map((act: any, i: number) => (
                <li key={i} className="border-t border-neutral-100 pt-2 text-sm">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium">{act.title}</span>
                    <span className="text-xs uppercase tracking-wide px-2 py-0.5 rounded bg-neutral-100 text-neutral-700">{act.priority}</span>
                    <span className="text-xs text-neutral-500">{act.actionType}</span>
                  </div>
                  <p className="text-neutral-600 mt-1">{act.rationale}</p>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <section aria-labelledby="outreach-heading" className="space-y-4">
        <h2 id="outreach-heading" className="text-lg font-semibold">Draft outreach</h2>

        <form onSubmit={runOutreach} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="to" className="block text-sm font-medium text-neutral-800 mb-1">Recipient email</label>
              <input
                id="to"
                type="email"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900"
              />
            </div>
            <div>
              <label htmlFor="rname" className="block text-sm font-medium text-neutral-800 mb-1">Recipient name (optional)</label>
              <input
                id="rname"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900"
              />
            </div>
          </div>
          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-neutral-800 mb-1">Context / notes (optional)</label>
            <textarea
              id="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
          </div>
          <button
            type="submit"
            disabled={!!busy}
            className="px-4 py-2 border border-neutral-300 bg-white rounded-lg font-medium hover:bg-neutral-50 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900"
          >
            {busy === 'outreach' ? 'Drafting…' : 'Draft outreach'}
          </button>
          <p className="text-xs text-neutral-500">
            Drafts are not sent automatically. Approve them on the <Link href="/approvals" className="underline">Approvals</Link> page.
          </p>
        </form>

        {outreach.length === 0 ? (
          <p className="text-sm text-neutral-500">No outreach drafts yet.</p>
        ) : (
          outreach.map((a) => (
            <article key={a.id} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-medium">{a.payload.subject}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase tracking-wide text-neutral-500">{a.status}</span>
                  <CopyButton text={outreachToText(a.payload)} label="Copy email" copiedLabel="Copied email" />
                </div>
              </div>
              <p className="text-xs text-neutral-500">To: {a.payload.to}</p>
              <pre className="text-sm whitespace-pre-wrap font-sans text-neutral-800">{a.payload.body}</pre>
              <p className="text-xs text-neutral-500">Why: {a.payload.rationale}</p>
            </article>
          ))
        )}
      </section>

      <section aria-labelledby="condensed-heading" className="space-y-3">
        <h2 id="condensed-heading" className="text-lg font-semibold">Condensed versions</h2>
        {condensed.length === 0 && <p className="text-sm text-neutral-500">None yet.</p>}
        {condensed.map((a) => (
          <article
            key={a.id}
            className={`bg-white border border-neutral-200 rounded-xl p-5 space-y-2 ${a.status === 'rejected' ? 'opacity-60' : ''}`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <StatusBadge status={a.status} />
                <span className="text-xs text-neutral-500">{new Date(a.createdAt).toLocaleString()}</span>
              </div>
              <div className="flex items-center gap-2">
                {a.status === 'draft' && (
                  <>
                    <button
                      type="button"
                      onClick={() => reviewVariant(a.id, 'accept')}
                      disabled={actingId === a.id}
                      className="px-3 py-1.5 bg-neutral-900 text-white rounded-lg text-xs font-medium hover:bg-neutral-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-1"
                    >
                      {actingId === a.id ? 'Working…' : 'Accept variant'}
                    </button>
                    <button
                      type="button"
                      onClick={() => reviewVariant(a.id, 'reject')}
                      disabled={actingId === a.id}
                      className="px-3 py-1.5 border border-neutral-300 bg-white rounded-lg text-xs font-medium hover:bg-neutral-50 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-1"
                    >
                      Reject
                    </button>
                  </>
                )}
                <CopyButton text={condensedBriefToText(a.payload)} label="Copy summary" copiedLabel="Copied summary" />
              </div>
            </div>
            <p className="text-sm">{a.payload.summary}</p>
            <div>
              <h3 className="text-xs font-medium uppercase tracking-wide text-neutral-500">Key points</h3>
              <ul className="list-disc pl-5 text-sm mt-1 space-y-1">
                {(a.payload.keyPoints ?? []).map((p: string, i: number) => <li key={i}>{p}</li>)}
              </ul>
            </div>
            <p className="text-sm"><span className="text-neutral-500">Recommended focus:</span> {a.payload.recommendedFocus}</p>
          </article>
        ))}
      </section>
    </div>
  );
}