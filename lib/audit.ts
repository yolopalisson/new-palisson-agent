import { db } from '@/lib/db';
import { auditLog } from '@/lib/db/schema';

export async function writeAudit(entry: {
  userId?: string;
  actor: string;
  action: string;
  targetType?: string;
  targetId?: string;
  inputHash?: string;
  outputHash?: string;
  metadata?: Record<string, unknown>;
}) {
  await db.insert(auditLog).values(entry);
}