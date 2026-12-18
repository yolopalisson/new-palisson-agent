import { generateObject } from 'ai';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs, artifacts } from '@/lib/db/schema';
import { writeAudit } from '@/lib/audit';
import { sha256 } from '@/lib/crypto';
import { geminiFlash } from '@/lib/models';
import { generateObjectWithFallback } from '@/lib/llm';
import { getBrandVoice, formatBrandVoiceForPrompt } from '@/lib/brand-voice';

export const BriefPayloadSchema = z.object({
  title: z.string().describe('Short descriptive title for the brief'),
  objective: z.string().describe('Primary business objective in one or two sentences'),
  audience: z.string().describe('Target audience or segment'),
  channels: z.array(z.string()).describe('Relevant marketing channels, e.g. SEO, email, social'),
  kpi: z.string().describe('Primary metric that defines success'),
  constraints: z.array(z.string()).describe('Limits, brand rules, budget or timing constraints'),
  deadline: z.string().nullable().describe('ISO date or human-readable deadline, null if none'),
  notes: z.string().nullable().describe('Additional context, null if none'),
});

export type BriefPayload = z.infer<typeof BriefPayloadSchema>;

export const CondensedBriefSchema = z.object({
  summary: z.string().describe('Two-to-three sentence executive summary'),
  keyPoints: z.array(z.string()).describe('3–6 bullet points covering the essentials'),
  kpis: z.array(z.string()).describe('Success metrics preserved verbatim'),
  constraints: z.array(z.string()).describe('Constraints preserved verbatim'),
  recommendedFocus: z.string().describe('The single most important next focus area'),
});

/** Turn a rough prompt or imported content into a structured brief — Gemini. */
export async function createBriefFromPrompt(
  input: string,
  userId: string,
  opts?: { sourceLabel?: string; sourceUrl?: string }
) {
  const brand = await getBrandVoice(userId);
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Brief input is empty.');

  const sourceHeader = opts?.sourceLabel
    ? `Source: ${opts.sourceLabel}${opts.sourceUrl ? ` (${opts.sourceUrl})` : ''}\n\n`
    : '';

  const { object } = await generateObject({
    model: geminiFlash,
    schema: BriefPayloadSchema,
    system: [
      'You are a marketing brief editor for the studio below.',
      formatBrandVoiceForPrompt(brand),
      'The input may be a short rough instruction OR raw content imported from a URL or document. In both cases, extract or infer a crisp structured marketing brief. Keep constraints and KPIs literal; never invent numbers not present in the input. If a field is not stated, write a short sensible default instead of leaving it empty.',
    ].join('\n\n'),
    prompt: `${sourceHeader}${trimmed}`,
  });

  const [row] = await db
    .insert(briefs)
    .values({ userId, title: object.title, payload: object, status: 'active' })
    .returning();

  await writeAudit({
    userId,
    actor: 'agent:brief',
    action: opts?.sourceLabel ? 'import_brief' : 'create_brief',
    targetType: 'brief',
    targetId: row.id,
    inputHash: sha256(trimmed),
    outputHash: sha256(JSON.stringify(object)),
    metadata: {
      model: 'gemini',
      ...(opts?.sourceLabel
        ? { source: opts.sourceLabel, sourceUrl: opts.sourceUrl ?? null }
        : {}),
    },
  });

  return row;
}

/** Condense an existing brief — DeepSeek primary, Gemini fallback. */
export async function condenseBrief(briefId: string, userId: string) {
  const brief = await db.query.briefs.findFirst({ where: eq(briefs.id, briefId) });
  if (!brief) throw new Error('Brief not found');

  const brand = await getBrandVoice(userId);

  const { object, usedModel, primaryError } = await generateObjectWithFallback({
    schema: CondensedBriefSchema,
    system: [
      'You condense marketing briefs. Preserve every constraint and KPI verbatim. Be concise and factual.',
      '',
      formatBrandVoiceForPrompt(brand),
    ].join('\n'),
    prompt: `Brief JSON:\n${JSON.stringify(brief.payload, null, 2)}`,
  });

  const [artifact] = await db
    .insert(artifacts)
    .values({
      userId,
      briefId,
      type: 'condensed_brief',
      payload: object,
      requiresApproval: false,
      status: 'draft',
    })
    .returning();

  await writeAudit({
    userId,
    actor: 'agent:brief',
    action: 'condense_brief',
    targetType: 'brief',
    targetId: briefId,
    outputHash: sha256(JSON.stringify(object)),
    metadata: { model: usedModel, fallbackReason: primaryError ?? null },
  });

  return artifact;
}