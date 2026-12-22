import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs, artifacts } from '@/lib/db/schema';
import { writeAudit } from '@/lib/audit';
import { sha256 } from '@/lib/crypto';
import { getModelChain } from '@/lib/models';
import { generateObjectWithFallback } from '@/lib/llm';
import { getAnalyticsSnapshot } from '@/lib/ga4/snapshot';
import { getBrandVoice, formatBrandVoiceForPrompt } from '@/lib/brand-voice';
import {
  getAcceptedResearchForBrief,
  formatResearchContextForPrompt,
} from '@/lib/research-context';

export const RecommendationSchema = z.object({
  summary: z.string().describe('Two-sentence overview of what the brief needs next'),
  actions: z
    .array(
      z.object({
        title: z.string().describe('Short, concrete next action'),
        rationale: z.string().describe('Why this action follows from the brief and data'),
        actionType: z.enum(['outreach', 'content', 'seo', 'ads', 'research', 'follow_up']),
        priority: z.enum(['high', 'medium', 'low']),
        confidence: z.number().min(0).max(1),
      })
    )
    .min(1)
    .max(6),
});

export async function recommendActions(briefId: string, userId: string) {
  const [brief] = await db.select().from(briefs).where(eq(briefs.id, briefId)).limit(1);
  if (!brief) throw new Error('Brief not found');

  const [snapshot, brand, research] = await Promise.all([
    getAnalyticsSnapshot(userId),
    getBrandVoice(userId),
    getAcceptedResearchForBrief(briefId, userId),
  ]);

  const researchContext = formatResearchContextForPrompt(research);

  const { object, usedProvider, primaryError } = await generateObjectWithFallback({
    schema: RecommendationSchema,
    system: [
      'You are a pragmatic marketing strategist for the studio below.',
      formatBrandVoiceForPrompt(brand),
      'Suggest concrete next actions grounded only in the brief, any accepted competitor research, and any analytics provided. Never invent metrics, traffic numbers, or client names. Be direct and practical.',
      researchContext
        ? 'Where relevant, use the accepted competitor research for grounded positioning gaps; do not invent additional competitor facts.'
        : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    prompt: JSON.stringify(
      {
        brief: brief.payload,
        acceptedResearch: researchContext || null,
        ga4Snapshot: snapshot.connected
          ? { channels: snapshot.channels.slice(0, 6) }
          : { connected: false, note: 'GA4 not connected yet; rely on the brief and research only.' },
      },
      null,
      2
    ),
    models: getModelChain(),
  });

  const [artifact] = await db
    .insert(artifacts)
    .values({
      userId,
      briefId,
      type: 'recommendation',
      payload: object,
      actionType: 'recommendation',
      requiresApproval: false,
      status: 'draft',
    })
    .returning();

  await writeAudit({
    userId,
    actor: 'agent:recommend',
    action: 'recommend_actions',
    targetType: 'brief',
    targetId: briefId,
    outputHash: sha256(JSON.stringify(object)),
    metadata: { model: usedProvider, fallbackReason: primaryError ?? null },
  });

  return artifact;
}