/**
 * embeddingService.ts
 * ─────────────────────────────────────────────────────────
 * SINGLE GATEWAY for all embedding calls.
 * Uses Google Gemini text-embedding-004 ONLY (768 dims).
 *
 * Rate limiter: Gemini free tier = 5 requests/minute.
 * Uses a sliding-window limiter — automatically waits before
 * calls that would exceed the quota. No manual sleep needed.
 * ─────────────────────────────────────────────────────────
 */

import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const EMBEDDING_MODEL = 'text-embedding-004';

// ─── Sliding-window rate limiter ──────────────────────────
// Tracks timestamps of recent calls. If we've hit the limit,
// waits until the oldest call falls outside the window.

const RATE_LIMIT_RPM = 5;           // max requests per minute
const WINDOW_MS      = 60_000;      // 1 minute in ms
const BUFFER_MS      = 500;         // small safety buffer

const callTimestamps: number[] = [];

async function waitForRateLimit(): Promise<void> {
  const now = Date.now();

  // Drop timestamps older than the window
  while (callTimestamps.length > 0 && now - callTimestamps[0] >= WINDOW_MS) {
    callTimestamps.shift();
  }

  if (callTimestamps.length >= RATE_LIMIT_RPM) {
    // Must wait until oldest call exits the window
    const oldestCall = callTimestamps[0];
    const waitMs = WINDOW_MS - (now - oldestCall) + BUFFER_MS;

    if (waitMs > 0) {
      console.log(`[embeddings] Rate limit: waiting ${(waitMs / 1000).toFixed(1)}s for Gemini quota...`);
      await new Promise(res => setTimeout(res, waitMs));

      // Re-prune after waiting
      const after = Date.now();
      while (callTimestamps.length > 0 && after - callTimestamps[0] >= WINDOW_MS) {
        callTimestamps.shift();
      }
    }
  }

  callTimestamps.push(Date.now());
}

// ─── Public API ───────────────────────────────────────────

export async function embedText(text: string): Promise<number[]> {
  await waitForRateLimit();
  const model = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });
  const result = await model.embedContent(text);
  return result.embedding.values;
}

/**
 * embedBatch — sequential (not parallel) to respect the rate limit.
 * Parallel calls would all race through waitForRateLimit at t=0
 * and get throttled correctly, but sequential is easier to reason about.
 */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  const results: number[][] = [];
  for (const text of texts) {
    results.push(await embedText(text));
  }
  return results;
}

/** Returns current rate limiter state — useful for debugging. */
export function getRateLimiterStatus(): { callsInWindow: number; limit: number; nextSlotInMs: number } {
  const now = Date.now();
  const active = callTimestamps.filter(t => now - t < WINDOW_MS);
  const nextSlotInMs = active.length >= RATE_LIMIT_RPM
    ? Math.max(0, WINDOW_MS - (now - active[0]) + BUFFER_MS)
    : 0;
  return { callsInWindow: active.length, limit: RATE_LIMIT_RPM, nextSlotInMs };
}

