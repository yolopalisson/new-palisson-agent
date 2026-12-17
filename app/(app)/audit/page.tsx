import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { auditLog } from '@/lib/db/schema';
import { AuditList, type AuditRow } from '@/components/audit-list';

export const dynamic = 'force-dynamic';

export default async function AuditPage() {
  const rows = await db
    .select()
    .from(auditLog)
    .orderBy(desc(auditLog.createdAt))
    .limit(200);

  const serialized: AuditRow[] = rows.map((r) => ({
    id: r.id,
    actor: r.actor,
    action: r.action,
    targetType: r.targetType ?? null,
    targetId: r.targetId ?? null,
    createdAt: r.createdAt.toISOString(),
  }));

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

      <div className="pal-enter" style={{ animationDelay: '60ms' }}>
        <AuditList rows={serialized} />
      </div>
    </div>
  );
}