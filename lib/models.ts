import { google } from '@ai-sdk/google';
import { groq } from '@ai-sdk/groq';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import type { LanguageModel } from 'ai';

export const geminiFlash = google('gemini-3.6-flash');
export const geminiFlashLite = google('gemini-3.6-flash-lite');
export const geminiPro = google('gemini-3.5-pro');

export const groqChat = groq(
  process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b'
);

const openRouterApiKey = process.env.OPENROUTER_API_KEY?.trim();
const openRouterModelId =
  process.env.OPENROUTER_MODEL?.trim() ||
  'deepseek/deepseek-chat-v3-0324:free';

const openRouterProvider = openRouterApiKey
  ? createOpenRouter({ apiKey: openRouterApiKey })
  : null;

export const openRouterChat: LanguageModel | null = openRouterProvider
  ? typeof (openRouterProvider as any).chat === 'function'
    ? (openRouterProvider as any).chat(openRouterModelId)
    : openRouterProvider(openRouterModelId)
  : null;

export type ChainEntry = {
  model: LanguageModel;
  provider: string;
};

function buildChain(entries: (ChainEntry | null)[]): ChainEntry[] {
  return entries.filter((e): e is ChainEntry => e !== null);
}

/**
 * Unified model chain for every agent flow:
 * Gemini primary → Groq fallback → OpenRouter free fallback.
 * OpenRouter is skipped automatically if OPENROUTER_API_KEY is not set.
 */
export function getModelChain(): ChainEntry[] {
  return buildChain([
    { model: geminiFlash, provider: 'gemini' },
    { model: groqChat, provider: 'groq' },
    openRouterChat ? { model: openRouterChat, provider: 'openrouter' } : null,
  ]);
}

// Kept as aliases so existing imports still work.
export const getPrimaryChain = getModelChain;
export const getReasoningChain = getModelChain;