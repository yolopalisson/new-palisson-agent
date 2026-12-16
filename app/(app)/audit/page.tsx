import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { auditLog } from '@/lib/db/schema';

export const dynamic = 'force-dynamic';

export default async function AuditPage() {
  const rows = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(200);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Audit log</h1>
        <p className="text-neutral-600 mt-1">Append-only record of agent calls, sign-ins, and approvals.</p>
      </header>

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-neutral-700">
            <tr>
              <th scope="col" className="text-left px-4 py-2 font-medium">Time</th>
              <th scope="col" className="text-left px-4 py-2 font-medium">Actor</th>
              <th scope="col" className="text-left px-4 py-2 font-medium">Action</th>
              <th scope="col" className="text-left px-4 py-2 font-medium">Target</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2 text-neutral-600 whitespace-nowrap">
                  {new Date(r.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-2 font-mono text-xs">{r.actor}</td>
                <td className="px-4 py-2">{r.action}</td>
                <td className="px-4 py-2 text-neutral-600">
                  {r.targetType}{r.targetId ? `:${r.targetId}` : ''}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-neutral-500">No events yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}