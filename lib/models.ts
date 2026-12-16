import { google } from '@ai-sdk/google';
import { deepseek } from '@ai-sdk/deepseek';

// Gemini — fast structured output and general generation
export const geminiFlash = google('gemini-3.5-flash');
export const geminiPro = google('gemini-3.5-pro');

// DeepSeek — reasoning-heavy flows
export const deepseekChat = deepseek('deepseek-chat');
export const deepseekReasoner = deepseek('deepseek-reasoner');