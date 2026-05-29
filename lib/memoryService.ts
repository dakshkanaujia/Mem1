/**
 * memoryService.ts
 * ─────────────────────────────────────────────────────────
 * Core memory pipeline:
 *   - storeMemory()       — embed → score → persist
 *   - retrieveMemories()  — hybrid pgvector + importance + recency
 *   - getHeuristicScore() — pre-filter (no LLM call for trivial messages)
 *   - scoreImportance()   — Haiku scoring (only called if heuristic returns null)
 *   - classifySemantic()  — Haiku classification
 * ─────────────────────────────────────────────────────────
 */

import { getSupabaseServer } from './supabaseServer';
import { embedText } from './embeddingService';
import { callClaude } from './claudeService';

export const DEMO_USER_ID = 'demo-user';

// ─── Types ───────────────────────────────────────────────

export type MemoryType = 'episodic' | 'semantic' | 'reflection';

export interface Memory {
  id: string;
  user_id: string;
  session_id: string | null;
  type: MemoryType;
  content: string;
  label: string | null;
  importance: number;
  embedding?: number[];
  created_at: string;
  updated_at: string;
}

export interface SemanticResult {
  is_semantic: boolean;
  label: string;
  confidence: number;
}

// ─── Heuristic Pre-filter ────────────────────────────────
// These patterns skip the Haiku LLM call entirely.

const SKIP_SCORING_PATTERN = /^(hi|hello|ok|okay|thanks|thank you|yes|no|sure|great|got it|cool|nice|yep|nope|bye|lol|haha)$/i;

const HIGH_IMPORTANCE_KEYWORDS = [
  'interview', 'deadline', 'project', 'goal', 'prefer', 'always', 'never',
  'hate', 'love', 'need', 'want', 'must', 'learning', 'studying', 'building',
  'plan', 'career', 'job', 'internship', 'research', 'focus', 'important',
];

export function getHeuristicScore(content: string): number | null {
  const trimmed = content.trim();

  // Pure greetings/trivial → 0.1, no LLM call
  if (SKIP_SCORING_PATTERN.test(trimmed)) return 0.1;

  const wordCount = trimmed.split(/\s+/).length;

  // Short messages (< 10 words) → heuristic, no LLM call
  if (wordCount < 10) {
    const lower = trimmed.toLowerCase();
    const hasHighKw = HIGH_IMPORTANCE_KEYWORDS.some(kw => lower.includes(kw));
    return hasHighKw ? 0.7 : 0.4;
  }

  // Long messages → call Haiku
  return null;
}

// ─── Importance Scoring (Haiku) ──────────────────────────

export async function scoreImportance(content: string): Promise<number> {
  const heuristic = getHeuristicScore(content);
  if (heuristic !== null) return heuristic;

  const prompt = `Rate importance 1-10 for understanding user's long-term goals/preferences.
Casual talk=1-3, preferences=4-6, goals/plans=7-10.
Memory: "${content.slice(0, 300)}"
Reply with only a number.`;

  try {
    const result = await callClaude('score', prompt, 5);
    const score = parseInt(result.replace(/\D/g, ''), 10);
    if (isNaN(score)) return 0.5;
    return Math.min(Math.max(score / 10, 0.0), 1.0);
  } catch {
    return 0.5; // Default on error
  }
}

// ─── Semantic Classification (Haiku) ─────────────────────

export async function classifySemantic(
  content: string,
  recentContext: string[]
): Promise<SemanticResult | null> {
  const contextStr = recentContext.slice(-3).join(' | ').slice(0, 300);

  const prompt = `Does this message express a user preference, goal, or stable trait?
Recent context: ${contextStr}
Message: "${content.slice(0, 200)}"
Return JSON only: {"is_semantic": true/false, "label": "short label", "confidence": 0.0-1.0}`;

  try {
    const result = await callClaude('classify', prompt, 80);
    // Strip markdown fences Haiku sometimes wraps around JSON
    const clean = result.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const parsed = JSON.parse(clean) as SemanticResult;
    if (!parsed.is_semantic) return null;
    if (parsed.confidence < 0.6) return null;
    return parsed;
  } catch (e) {
    console.error('[classifySemantic] parse error:', e);
    return null;
  }
}

// ─── Store Memory ─────────────────────────────────────────

export async function storeMemory(params: {
  type: MemoryType;
  content: string;
  session_id: string;
  importance?: number;
  label?: string;
  embed?: boolean;
}): Promise<Memory> {
  const supabase = getSupabaseServer();

  const importance = params.importance ?? (await scoreImportance(params.content));
  let embedding: number[] | null = null;

  if (params.embed !== false) {
    try {
      embedding = await embedText(params.content);
    } catch {
      // embedding failure is non-fatal
    }
  }

  const record = {
    user_id: DEMO_USER_ID,
    session_id: params.session_id,
    type: params.type,
    content: params.content,
    label: params.label ?? null,
    importance,
    embedding: embedding ? `[${embedding.join(',')}]` : null,
  };

  const { data, error } = await supabase
    .from('memories')
    .insert(record)
    .select()
    .single();

  if (error) throw new Error(`Failed to store memory: ${error.message}`);
  return data as Memory;
}

// ─── Hybrid Retrieval ─────────────────────────────────────
// Formula: 0.5 × vector_similarity + 0.3 × importance + 0.2 × recency

export async function retrieveMemories(params: {
  query: string;
  limit?: number;
  sessionId?: string;
}): Promise<Memory[]> {
  const supabase = getSupabaseServer();
  const limit = params.limit ?? 5;

  // Embed query
  let queryEmbedding: number[] | null = null;
  try {
    queryEmbedding = await embedText(params.query);
  } catch {
    // Fall back to importance + recency only
  }

  if (queryEmbedding) {
    // pgvector cosine similarity → top 20 candidates → re-rank
    const embeddingStr = `[${queryEmbedding.join(',')}]`;

    const { data, error } = await supabase.rpc('match_memories', {
      query_embedding: embeddingStr,
      match_count: 20,
      user_id_filter: DEMO_USER_ID,
    });

    if (!error && data && data.length > 0) {
      const now = Date.now();
      const reranked = (data as Array<Memory & { similarity: number }>)
        .map(m => {
          const daysSince = (now - new Date(m.created_at).getTime()) / 86400000;
          const recency = 1 / (1 + daysSince);
          const finalScore = 0.5 * (m.similarity ?? 0) + 0.3 * m.importance + 0.2 * recency;
          return { ...m, finalScore };
        })
        .sort((a, b) => b.finalScore - a.finalScore)
        .slice(0, limit);

      return reranked;
    }
  }

  // Fallback: recency + importance sort
  const { data, error } = await supabase
    .from('memories')
    .select('*')
    .eq('user_id', DEMO_USER_ID)
    .order('importance', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to retrieve memories: ${error.message}`);
  return (data ?? []) as Memory[];
}

// ─── Fetch All Memories (Dashboard) ──────────────────────

export async function getAllMemories(params: {
  type?: MemoryType;
  limit?: number;
}): Promise<Memory[]> {
  const supabase = getSupabaseServer();

  let query = supabase
    .from('memories')
    .select('id, user_id, session_id, type, content, label, importance, created_at, updated_at')
    .eq('user_id', DEMO_USER_ID)
    .order('created_at', { ascending: false })
    .limit(params.limit ?? 100);

  if (params.type) {
    query = query.eq('type', params.type);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to fetch memories: ${error.message}`);
  return (data ?? []) as Memory[];
}

// ─── Count Recent Memories (for reflection trigger) ──────

export async function countMemoriesSince(since: Date): Promise<number> {
  const supabase = getSupabaseServer();
  const { count, error } = await supabase
    .from('memories')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', DEMO_USER_ID)
    .neq('type', 'reflection')
    .gte('created_at', since.toISOString());

  if (error) return 0;
  return count ?? 0;
}

// ─── Get Latest Reflection ────────────────────────────────

export async function getLatestReflection(): Promise<Memory | null> {
  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from('memories')
    .select('*')
    .eq('user_id', DEMO_USER_ID)
    .eq('type', 'reflection')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;
  return data as Memory;
}

// ─── Get Total Memory Count ───────────────────────────────

export async function getTotalMemoryCount(): Promise<number> {
  const supabase = getSupabaseServer();
  const { count } = await supabase
    .from('memories')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', DEMO_USER_ID)
    .neq('type', 'reflection');

  return count ?? 0;
}
