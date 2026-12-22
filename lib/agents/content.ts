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
import {
  CONTENT_CHANNEL_IDS,
  CONTENT_CHANNEL_LABELS,
  isContentChannel,
  type ContentChannel,
} from '@/lib/content-channels';

export const ContentPieceSchema = z.object({
  channel: z.enum(['linkedin', 'email_newsletter', 'landing_page', 'social_short', 'seo_meta']),
  title: z.string().describe('Short internal headline/title for this piece'),
  body: z.string().describe('Ready-to-use plain-text copy for this channel (no markdown headings)'),
  hashtags: z.array(z.string()).describe('Relevant hashtags for social channels; empty for non-social'),
  cta: z.string().nullable().describe('One clear call to action, or null'),
  notes: z.string().nullable().describe('Short placement/length note, or null'),
});

export const ContentPackSchema = z.object({
  summary: z.string().describe('One or two sentence summary of this content pack'),
  pieces: z.array(ContentPieceSchema).min(1).max(6),
});

export async function generateContentPack(input: {
  briefId: string;
  userId: string;
  channels?: ContentChannel[];
}) {
  const [brief] = await db
    .select()
    .from(briefs)
    .where(eq(briefs.id, input.briefId))
    .limit(1);
  if (!brief) throw new Error('Brief not found');

  const requested: ContentChannel[] =
    input.channels && input.channels.length > 0
      ? input.channels.filter(isContentChannel)
      : [...CONTENT_CHANNEL_IDS];

  if (requested.length === 0) {
    throw new Error('Select at least one channel to generate.');
  }

  const [snapshot, brand, research] = await Promise.all([
    getAnalyticsSnapshot(input.userId),
    getBrandVoice(input.userId),
    getAcceptedResearchForBrief(input.briefId, input.userId),
  ]);

  const researchContext = formatResearchContextForPrompt(research);

  const { object, usedProvider } = await generateObjectWithFallback({
    schema: ContentPackSchema,
    system: [
      'You write multi-channel marketing content for the studio below.',
      formatBrandVoiceForPrompt(brand),
      'Rules: follow the brand voice strictly and avoid every banned phrase. Plainspoken, specific, no hype, no fabricated claims or metrics. Write plain text only (no markdown headings or bullets). Return exactly one piece per requested channel, in the requested order. Match each channel’s natural format and length.',
      researchContext
        ? 'If accepted competitor research is provided, use it only for grounded positioning context; do not invent facts beyond it.'
        : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    prompt: JSON.stringify(
      {
        brief: brief.payload,
        requestedChannels: requested.map((id) => ({
          id,
          label: CONTENT_CHANNEL_LABELS[id],
        })),
        acceptedResearch: researchContext || null,
        ga4Snapshot: snapshot.connected
          ? { channels: snapshot.channels.slice(0, 5) }
          : { connected: false },
      },
      null,
      2
    ),
    models: getModelChain(),
  });

  const byChannel = new Map(object.pieces.map((p) => [p.channel, p]));
  const ordered = requested
    .map((c) => byChannel.get(c))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const finalPayload = {
    summary: object.summary,
    channels: requested,
    pieces: ordered.length > 0 ? ordered : object.pieces,
  };

  const [artifact] = await db
    .insert(artifacts)
    .values({
      userId: input.userId,
      briefId: input.briefId,
      type: 'content_pack',
      payload: finalPayload,
      actionType: 'content',
      requiresApproval: false,
      status: 'draft',
    })
    .returning();

  await writeAudit({
    userId: input.userId,
    actor: 'agent:content',
    action: 'generate_content_pack',
    targetType: 'brief',
    targetId: input.briefId,
    outputHash: sha256(JSON.stringify(finalPayload)),
    metadata: { channels: requested, model: usedProvider },
  });

  return artifact;
}