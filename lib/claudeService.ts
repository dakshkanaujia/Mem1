/**
 * claudeService.ts
 * ─────────────────────────────────────────────────────────
 * SINGLE GATEWAY for all Anthropic API calls.
 * Model selection is ENFORCED here — never bypass this service.
 * ─────────────────────────────────────────────────────────
 * Task → Model mapping:
 *   chat     → claude-sonnet-4-5          (user-facing, quality matters)
 *   score    → claude-haiku-4-5-20251001  (single number, trivial)
 *   classify → claude-haiku-4-5-20251001  (binary + label, trivial)
 *   reflect  → claude-haiku-4-5-20251001  (summarization, Haiku sufficient)
 *   extract  → claude-haiku-4-5-20251001  (entity list, trivial)
 */

import Anthropic from '@anthropic-ai/sdk';

export type TaskType = 'chat' | 'score' | 'classify' | 'reflect' | 'extract';

const MODEL_MAP: Record<TaskType, string> = {
  chat:     'claude-sonnet-4-5',
  score:    'claude-haiku-4-5-20251001',
  classify: 'claude-haiku-4-5-20251001',
  reflect:  'claude-haiku-4-5-20251001',
  extract:  'claude-haiku-4-5-20251001',
};

const client = new Anthropic({
  apiKey:  process.env.ANTHROPIC_API_KEY!,
  timeout: 60_000,   // 60 s per request (default is 10 min — too long for evals)
});

// ─── Retry helpers ────────────────────────────────────────

const MAX_RETRIES = 3;
const RETRY_BASE_MS = 2_000; // 2s, 4s, 8s

function isRetryable(err: unknown): boolean {
  const msg = String(err);
  return (
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('fetch failed') ||
    msg.includes('Connection error') ||
    msg.includes('APIConnectionError')
  );
}

async function sleep(ms: number) {
  return new Promise(res => setTimeout(res, ms));
}

// ─── Main caller ──────────────────────────────────────────

export async function callClaude(
  task: TaskType,
  prompt: string,
  maxTokens: number,
  systemPrompt?: string
): Promise<string> {
  const model = MODEL_MAP[task];
  let lastErr: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await client.messages.create({
        model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content: prompt }],
      });

      const block = response.content[0];
      if (block.type !== 'text') throw new Error('Unexpected response type from Claude');
      return block.text.trim();
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES && isRetryable(err)) {
        const waitMs = RETRY_BASE_MS * Math.pow(2, attempt - 1);
        console.warn(`[claude] ${task} attempt ${attempt} failed (${String(err).split('\n')[0]}). Retrying in ${waitMs / 1000}s...`);
        await sleep(waitMs);
      } else {
        break; // non-retryable (auth, bad request, etc.) — throw immediately
      }
    }
  }

  throw lastErr;
}

