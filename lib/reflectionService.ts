/**
 * reflectionService.ts
 * ─────────────────────────────────────────────────────────
 * Handles:
 *   - Reflection trigger (every 5 new memories, 10-min debounce)
 *   - Haiku reflection generation from last 15 memories
 *   - Graph entity extraction (cached, only after reflection)
 * ─────────────────────────────────────────────────────────
 */

import { getSupabaseServer } from './supabaseServer';
import { callClaude } from './claudeService';
import {
  DEMO_USER_ID,
  getAllMemories,
  getLatestReflection,
  getTotalMemoryCount,
  storeMemory,
  type Memory,
} from './memoryService';

// ─── Reflection Trigger ───────────────────────────────────

const REFLECTION_TRIGGER_COUNT = 5;
const REFLECTION_DEBOUNCE_MS = 10 * 60 * 1000; // 10 minutes

// Track total count at last reflection to trigger every N new memories
let _lastReflectedCount = 0;

export async function checkAndTriggerReflection(): Promise<string[] | null> {
  // Check debounce
  const latest = await getLatestReflection();
  if (latest) {
    const age = Date.now() - new Date(latest.created_at).getTime();
    if (age < REFLECTION_DEBOUNCE_MS) return null; // Too soon
  }

  // Check count threshold
  const total = await getTotalMemoryCount();
  if (total - _lastReflectedCount < REFLECTION_TRIGGER_COUNT) return null;

  const reflections = await generateReflection();
  if (reflections && reflections.length > 0) {
    _lastReflectedCount = total;
    // Also regenerate graph entities
    await extractAndCacheGraphEntities();
  }
  return reflections;
}

// ─── Reflection Generation (Haiku) ───────────────────────

export async function generateReflection(): Promise<string[]> {
  const memories = await getAllMemories({ limit: 15 });
  if (memories.length < 3) return [];

  // Strip embeddings, truncate content to 150 chars
  const memorySummaries = memories
    .filter(m => m.type !== 'reflection')
    .map(m => `[${m.type}] ${m.content.slice(0, 150)}`)
    .join('\n');

  const prompt = `Generate 1-3 abstract behavioral insights about this user from their memories.
Be high-level, not literal. Each insight max 20 words.
Memories:
${memorySummaries}
Return JSON array of strings only. Example: ["User values X", "User tends to Y"]`;

  try {
    const result = await callClaude('reflect', prompt, 200);
    const cleaned = result.replace(/```json\n?|\n?```/g, '').trim();
    const insights = JSON.parse(cleaned) as string[];

    // Store each insight as a reflection memory
    const session_id = 'reflection-' + Date.now();
    for (const insight of insights) {
      await storeMemory({
        type: 'reflection',
        content: insight,
        session_id,
        importance: 0.8,
        embed: false, // reflections don't need embeddings
      });
    }

    return insights;
  } catch {
    return [];
  }
}

// ─── Graph Entity Extraction (Haiku) ─────────────────────

export async function extractAndCacheGraphEntities(): Promise<void> {
  const supabase = getSupabaseServer();

  // Fetch top-10 memories by importance
  const { data: topMemories } = await supabase
    .from('memories')
    .select('content, importance, type')
    .eq('user_id', DEMO_USER_ID)
    .neq('type', 'reflection')
    .order('importance', { ascending: false })
    .limit(10);

  if (!topMemories || topMemories.length === 0) return;

  const memorySummaries = (topMemories as Memory[])
    .map(m => m.content.slice(0, 100))
    .join('\n');

  const prompt = `Extract 5 key topics from these memories as a graph.
Memories:
${memorySummaries}
Return JSON only, no explanation:
{"nodes":[{"id":"snake_case","label":"Human Label","importance":0.8}],"edges":[{"source":"id1","target":"id2","weight":0.5}]}`;

  try {
    const result = await callClaude('extract', prompt, 400);
    const cleaned = result.replace(/```json\n?|\n?```/g, '').trim();
    const graphData = JSON.parse(cleaned) as {
      nodes: Array<{ id: string; label: string; importance: number }>;
      edges: Array<{ source: string; target: string; weight: number }>;
    };

    // Upsert into memory_graph (keep only latest per user)
    await supabase.from('memory_graph').delete().eq('user_id', DEMO_USER_ID);
    await supabase.from('memory_graph').insert({
      user_id: DEMO_USER_ID,
      nodes: graphData.nodes,
      edges: graphData.edges,
      computed_at: new Date().toISOString(),
    });
  } catch (e) {
    console.error('[extractAndCacheGraphEntities] failed:', e);
    // Graph extraction failure is non-fatal
  }
}

// ─── Get Cached Graph ─────────────────────────────────────

export async function getCachedGraph() {
  const supabase = getSupabaseServer();
  const { data } = await supabase
    .from('memory_graph')
    .select('*')
    .eq('user_id', DEMO_USER_ID)
    .order('computed_at', { ascending: false })
    .limit(1)
    .single();

  return data ?? null;
}

// ─── Manual Force Reflection ──────────────────────────────

export async function forceReflection(): Promise<string[]> {
  const reflections = await generateReflection();
  await extractAndCacheGraphEntities();
  const total = await getTotalMemoryCount();
  _lastReflectedCount = total;
  return reflections;
}
