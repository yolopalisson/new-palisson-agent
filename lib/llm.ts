import { generateObject, type LanguageModel } from 'ai';
import { z } from 'zod';
import { getModelChain, type ChainEntry } from '@/lib/models';

export type FallbackGeneration<T> = {
  object: T;
  usedModel: 'primary' | 'fallback';
  usedProvider: string;
  primaryError?: string;
};

/**
 * Structured generation with an ordered fallback chain.
 * Each provider is tried once (maxRetries: 0). The first that returns a
 * valid object wins, and its provider name is returned for audit logging.
 */
export async function generateObjectWithFallback<S extends z.ZodTypeAny>(opts: {
  schema: S;
  system?: string;
  prompt: string;
  models?: ChainEntry[];
  // Backwards-compat options — ignored when `models` is supplied.
  primary?: LanguageModel;
  fallback?: LanguageModel;
}): Promise<FallbackGeneration<z.infer<S>>> {
  const chain: ChainEntry[] =
    opts.models && opts.models.length > 0
      ? opts.models
      : opts.primary || opts.fallback
        ? [
            ...(opts.primary
              ? [{ model: opts.primary, provider: 'primary' }]
              : []),
            ...(opts.fallback
              ? [{ model: opts.fallback, provider: 'fallback' }]
              : []),
          ]
        : getModelChain();

  const errors: { provider: string; message: string }[] = [];

  for (let i = 0; i < chain.length; i++) {
    const { model, provider } = chain[i];
    try {
      const { object } = await generateObject({
        model,
        schema: opts.schema as any,
        system: opts.system,
        prompt: opts.prompt,
        maxRetries: 0,
      });
      return {
        object: object as z.infer<S>,
        usedModel: i === 0 ? 'primary' : 'fallback',
        usedProvider: provider,
        primaryError: i > 0 ? errors[0]?.message : undefined,
      };
    } catch (err: any) {
      const message = err?.message ?? String(err);
      errors.push({ provider, message });
      console.warn(`[llm] ${provider} failed (${i + 1}/${chain.length}):`, message);
    }
  }

  throw new Error(
    `All AI models failed. ${errors
      .map((e) => `${e.provider}: ${e.message}`)
      .join(' | ')}`
  );
}