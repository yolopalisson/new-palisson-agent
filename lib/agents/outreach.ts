import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs, artifacts } from '@/lib/db/schema';
import { writeAudit } from '@/lib/audit';
import { sha256 } from '@/lib/crypto';
import { getModelChain } from '@/lib/models';
import { generateObjectWithFallback } from '@/lib/llm';
import { getAnalyticsSnapshot } from '@/lib/ga4/snapshot';
import { requiresHumanApproval } from '@/lib/policy';
import { getBrandVoice, formatBrandVoiceForPrompt } from '@/lib/brand-voice';
import {
  getAcceptedResearchForBrief,
  formatResearchContextForPrompt,
} from '@/lib/research-context';

export const OutreachSchema = z.object({
  subject: z.string().describe('Plain, honest email subject line under 70 characters'),
  body: z.string().describe('Plain-text outreach email ending with a clear next step'),
  rationale: z.string().describe('Why this message is appropriate for this recipient and brief'),
});

export async function draftOutreach(input: {
  briefId: string;
  userId: string;
  to: string;
  recipientName?: string;
  notes?: string;
}) {
  const [brief] = await db.select().from(briefs).where(eq(briefs.id, input.briefId)).limit(1);
  if (!brief) throw new Error('Brief not found');

  const [snapshot, brand, research] = await Promise.all([
    getAnalyticsSnapshot(input.userId),
    getBrandVoice(input.userId),
    getAcceptedResearchForBrief(input.briefId, input.userId),
  ]);

  const researchContext = formatResearchContextForPrompt(research);

  const { object, usedProvider } = await generateObjectWithFallback({
    schema: OutreachSchema,
    system: [
      'You write outreach emails for the studio below.',
      formatBrandVoiceForPrompt(brand),
      'Rules: follow the brand voice and avoid all banned phrases. No hype, no fabricated claims or metrics, no fake familiarity. Write in plain text only (no markdown syntax). Keep the subject concise (under 70 characters) and the email short enough to read in under 45 seconds. End with one clear next step. Do not claim analytics numbers that are not present in the provided snapshot.',
      researchContext
        ? 'If accepted competitor research is provided, use it only for grounded competitor context; do not invent facts beyond it.'
        : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    prompt: JSON.stringify(
      {
        brief: brief.payload,
        recipient: { email: input.to, name: input.recipientName ?? null },
        extraContext: input.notes ?? null,
        acceptedResearch: researchContext || null,
        ga4Snapshot: snapshot.connected
          ? { channels: snapshot.channels.slice(0, 6) }
          : { connected: false },
      },
      null,
      2
    ),
    models: getModelChain(),
  });

  const [artifact] = await db
    .insert(artifacts)
    .values({
      userId: input.userId,
      briefId: input.briefId,
      type: 'outreach',
      payload: {
        to: input.to,
        cc: null,
        recipientName: input.recipientName ?? null,
        subject: object.subject,
        body: object.body,
        rationale: object.rationale,
      },
      actionType: 'send_email',
      requiresApproval: requiresHumanApproval('send_email'),
      status: 'draft',
    })
    .returning();

  await writeAudit({
    userId: input.userId,
    actor: 'agent:outreach',
    action: 'draft_outreach',
    targetType: 'brief',
    targetId: input.briefId,
    outputHash: sha256(JSON.stringify(object)),
    metadata: { to: input.to, model: usedProvider },
  });

  return artifact;
}