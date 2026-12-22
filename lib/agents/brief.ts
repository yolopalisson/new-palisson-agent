import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { briefs, artifacts } from '@/lib/db/schema';
import { writeAudit } from '@/lib/audit';
import { sha256 } from '@/lib/crypto';
import { geminiFlash, deepseekChat } from '@/lib/models';
import { generateObjectWithFallback } from '@/lib/llm';
import { getBrandVoice, formatBrandVoiceForPrompt } from '@/lib/brand-voice';
import {
  getAcceptedResearchForBrief,
  formatResearchContextForPrompt,
} from '@/lib/research-context';

export const BriefPayloadSchema = z.object({
  title: z.string().describe('Short descriptive title, under 80 characters'),
  summary: z
    .string()
    .describe('2–3 sentence overview: what the campaign is, who it is for, and why now'),
  objective: z
    .string()
    .describe('Primary business objective in one or two sentences'),
  audience: z
    .string()
    .describe('Primary target audience or segment, specific enough to picture one person'),
  audiencePainPoints: z
    .array(z.string())
    .describe('2–4 concrete problems, questions, or frustrations the audience has'),
  offer: z
    .string()
    .nullable()
    .describe('What is being promoted (package, service, or offer); null if none'),
  coreMessage: z
    .string()
    .describe('The single most important sentence the audience should remember'),
  keyMessages: z
    .array(z.string())
    .describe('3–5 distinct supporting messages or angles, each specific and understandable on its own'),
  differentiators: z
    .array(z.string())
    .describe('1–4 points on why Palisson vs alternatives, grounded in the input or brand proof points; empty if none'),
  callToAction: z
    .string()
    .describe('The specific action the audience should take'),
  channels: z
    .array(z.string())
    .describe('1–5 practical marketing channels in plain language (e.g. SEO, Email, LinkedIn)'),
  kpi: z
    .string()
    .describe('Primary metric that defines success, preserved literally from the input'),
  successMetrics: z
    .array(z.string())
    .describe('Concrete measurable targets when numbers are stated; otherwise what to measure without inventing numbers; empty if none'),
  constraints: z
    .array(z.string())
    .describe('Limits, brand rules, budget or timing constraints preserved literally; empty if none'),
  risks: z
    .array(z.string())
    .describe('1–4 realistic watch-outs (timing, budget, messaging, dependencies); empty if none'),
  deadline: z
    .string()
    .nullable()
    .describe('ISO date or human-readable deadline, null if none'),
  firstSteps: z
    .array(z.string())
    .describe('3–6 ordered, concrete actions the owner can take this week'),
  assumptions: z
    .array(z.string())
    .describe('Every field or value inferred rather than stated in the input; empty if input was complete'),
  openQuestions: z
    .array(z.string())
    .describe('Genuine gaps that need the client or owner to answer before launch; empty if none'),
  notes: z
    .string()
    .nullable()
    .describe('Additional context, null if none'),
});

export type BriefPayload = z.infer<typeof BriefPayloadSchema>;

export const CondensedBriefSchema = z.object({
  summary: z.string().describe('Two-to-three sentence executive summary'),
  keyPoints: z.array(z.string()).describe('3–6 bullet points covering the essentials'),
  kpis: z.array(z.string()).describe('Success metrics preserved verbatim'),
  constraints: z.array(z.string()).describe('Constraints preserved verbatim'),
  recommendedFocus: z.string().describe('The single most important next focus area'),
});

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

  const systemPrompt = [
    'You are a senior marketing strategist and brief editor for the studio below.',
    formatBrandVoiceForPrompt(brand),
    '',
    'Turn the input — a rough instruction or raw imported content — into one comprehensive, actionable campaign brief.',
    'If the input is raw content rather than instructions, infer the campaign intent and structure it clearly.',
    '',
    'Quality bar:',
    '- Be concrete and specific; avoid vague marketing language.',
    '- Only use facts, numbers, names, and claims present in the input or the brand proof points. Never invent metrics, traffic numbers, or client names.',
    '- Distinguish the business objective (what the studio wants) from the core message (what the audience should remember) and the call to action.',
    '- audiencePainPoints: 2–4 specific problems or questions the audience actually has.',
    '- keyMessages: 3–5 distinct supporting angles, each understandable on its own.',
    '- differentiators: 1–4 points grounded in the input or the brand proof points; empty array if none.',
    '- channels: 1–5 practical channels in plain language.',
    '- successMetrics: concrete measurable targets when the input states numbers; otherwise name what to measure without inventing numbers.',
    '- firstSteps: 3–6 ordered, practical actions the owner can take this week.',
    '- risks: 1–4 realistic watch-outs; empty array if none.',
    '- openQuestions: only genuine gaps needing a human answer; empty array if none.',
    '- assumptions: list every field or value you inferred rather than read from the input; empty array if the input was complete.',
    '- Keep constraints and KPIs literal from the input.',
    '- Never use any banned phrase from the brand voice.',
    '- Write plain text; no markdown syntax inside field values.',
  ].join('\n');

  const { object, usedModel, primaryError } = await generateObjectWithFallback({
    schema: BriefPayloadSchema,
    system: systemPrompt,
    prompt: `${sourceHeader}${trimmed}`,
    primary: geminiFlash,
    fallback: deepseekChat,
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
      model: usedModel === 'primary' ? 'gemini' : 'deepseek-fallback',
      ...(primaryError ? { primaryError } : {}),
      ...(opts?.sourceLabel
        ? { source: opts.sourceLabel, sourceUrl: opts.sourceUrl ?? null }
        : {}),
    },
  });

  return row;
}

export async function condenseBrief(briefId: string, userId: string) {
  const brief = await db.query.briefs.findFirst({ where: eq(briefs.id, briefId) });
  if (!brief) throw new Error('Brief not found');

  const [brand, research] = await Promise.all([
    getBrandVoice(userId),
    getAcceptedResearchForBrief(briefId, userId),
  ]);

  const researchContext = formatResearchContextForPrompt(research);

  const { object, usedModel, primaryError } = await generateObjectWithFallback({
    schema: CondensedBriefSchema,
    system: [
      'You condense marketing briefs. Preserve every constraint and KPI verbatim. Be concise and factual.',
      '',
      formatBrandVoiceForPrompt(brand),
      researchContext
        ? `\n${researchContext}\nUse accepted competitor research only where directly relevant; do not invent competitor facts.`
        : '',
    ]
      .filter(Boolean)
      .join('\n'),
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