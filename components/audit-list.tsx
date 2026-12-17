'use client';

import { useMemo, useState } from 'react';

export type AuditRow = {
  id: string;
  actor: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  createdAt: string;
};

export function AuditList({ rows }: { rows: AuditRow[] }) {
  const [query, setQuery] = useState('');
  const [actorFilter, setActorFilter] = useState('all');

  const actors = useMemo(
    () => Array.from(new Set(rows.map((r) => r.actor))),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (actorFilter !== 'all' && r.actor !== actorFilter) return false;
      if (!q) return true;
      const target = `${r.targetType ?? ''}${r.targetId ? `:${r.targetId}` : ''}`;
      return (
        r.actor.toLowerCase().includes(q) ||
        r.action.toLowerCase().includes(q) ||
        target.toLowerCase().includes(q)
      );
    });
  }, [rows, query, actorFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="w-full sm:max-w-xs">
          <label htmlFor="audit-search" className="sr-only">
            Search audit events
          </label>
          <input
            id="audit-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actor, action, or target"
            className="pal-input"
          />
        </div>
        <div className="w-full sm:w-48">
          <label htmlFor="audit-actor-filter" className="sr-only">
            Filter audit events by actor
          </label>
          <select
            id="audit-actor-filter"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="pal-input"
          >
            <option value="all">All actors</option>
            {actors.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p role="status" aria-live="polite" className="text-xs pal-muted">
        Showing {filtered.length} of {rows.length} events
      </p>

      <div
        className="pal-card overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pal-ring)]"
        tabIndex={0}
        role="region"
        aria-label="Audit log table, scroll horizontally if needed"
      >
        <table className="w-full min-w-[620px] text-sm">
          <caption className="sr-only">
            Audit events, most recent first, up to 200 rows
          </caption>
          <thead className="bg-[rgba(246,244,239,0.74)] text-[var(--pal-ink)] border-b border-[var(--pal-border)]">
            <tr>
              <th scope="col" className="text-left px-4 py-3 font-semibold">
                Time
              </th>
              <th scope="col" className="text-left px-4 py-3 font-semibold">
                Actor
              </th>
              <th scope="col" className="text-left px-4 py-3 font-semibold">
                Action
              </th>
              <th scope="col" className="text-left px-4 py-3 font-semibold">
                Target
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--pal-border)]">
            {filtered.map((r, i) => (
              <tr
                key={r.id}
                className="pal-enter hover:bg-[var(--pal-paper)]/60 transition-colors"
                style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
              >
                <td className="px-4 py-3 pal-muted whitespace-nowrap tabular-nums">
                  {new Date(r.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[var(--pal-ink)]">
                  {r.actor}
                </td>
                <td className="px-4 py-3 font-medium text-[var(--pal-ink)]">
                  {r.action}
                </td>
                <td className="px-4 py-3 pal-muted">
                  {r.targetType}
                  {r.targetId ? `:${r.targetId}` : ''}
                </td>
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center pal-muted">
                  No events yet.
                </td>
              </tr>
            )}

            {rows.length > 0 && filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center pal-muted">
                  No events match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}