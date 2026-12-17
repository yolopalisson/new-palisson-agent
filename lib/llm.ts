import { generateObject, type LanguageModel } from 'ai';
import { z } from 'zod';
import { deepseekChat, geminiFlash } from '@/lib/models';

export type FallbackGeneration<T> = {
  object: T;
  usedModel: 'primary' | 'fallback';
  primaryError?: string;
};

/**
 * Structured generation with automatic fallback.
 * Default: DeepSeek primary, Gemini fallback.
 * Any failure on the primary (402 balance, 401 auth, 429 rate limit,
 * schema mismatch, timeout) retries once with the fallback model.
 */
export async function generateObjectWithFallback<S extends z.ZodTypeAny>(opts: {
  schema: S;
  system?: string;
  prompt: string;
  primary?: LanguageModel;
  fallback?: LanguageModel;
}): Promise<FallbackGeneration<z.infer<S>>> {
  const primary = opts.primary ?? deepseekChat;
  const fallback = opts.fallback ?? geminiFlash;

  try {
    const { object } = await generateObject({
      model: primary,
      schema: opts.schema,
      system: opts.system,
      prompt: opts.prompt,
      maxRetries: 0,
    });

    return { object, usedModel: 'primary' };
  } catch (primaryErr: any) {
    const primaryError = primaryErr?.message ?? String(primaryErr);
    console.warn('[llm] primary model failed, falling back to Gemini:', primaryError);

    try {
      const { object } = await generateObject({
        model: fallback,
        schema: opts.schema,
        system: opts.system,
        prompt: opts.prompt,
        maxRetries: 0,
      });

      return { object, usedModel: 'fallback', primaryError };
    } catch (fallbackErr: any) {
      const fallbackError = fallbackErr?.message ?? String(fallbackErr);
      throw new Error(
        `Both models failed. Primary: ${primaryError}. Fallback: ${fallbackError}`
      );
    }
  }
}