import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { auditLog } from '@/lib/db/schema';

export const dynamic = 'force-dynamic';

export default async function AuditPage() {
  const rows = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(200);

  return (
    <div className="space-y-6">
      <header className="pal-enter">
        <p className="pal-eyebrow">Governance</p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
          Audit log
        </h1>
        <p className="pal-muted mt-1 text-sm sm:text-base">
          Append-only record of agent calls, sign-ins, and approvals.
        </p>
      </header>

      <div
        className="pal-card pal-enter overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pal-ring)]"
        style={{ animationDelay: '60ms' }}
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
            {rows.map((r, i) => (
              <tr
                key={r.id}
                className="pal-enter hover:bg-[var(--pal-paper)]/60 transition-colors"
                style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
              >
                <td className="px-4 py-3 pal-muted whitespace-nowrap tabular-nums">
                  {new Date(r.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[var(--pal-ink)]">{r.actor}</td>
                <td className="px-4 py-3 font-medium text-[var(--pal-ink)]">{r.action}</td>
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
          </tbody>
        </table>
      </div>
    </div>
  );
}