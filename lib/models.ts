import { google } from '@ai-sdk/google';
import { deepseek } from '@ai-sdk/deepseek';
import { groq } from '@ai-sdk/groq';

// Gemini — fast structured output and general generation
export const geminiFlash = google('gemini-3.8-flash');
export const geminiPro = google('gemini-4-hydrogen');

// DeepSeek — reasoning-heavy flows
export const deepseekChat = groq('openai/gpt-oss-120b');
export const deepseekReasoner = groq('openai/gpt-oss-120b');