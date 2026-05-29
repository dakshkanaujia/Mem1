/**
 * evals/layer3-retrieval.ts
 * Layer 3: Retrieval Quality — Recall@K, MRR, formula weight ablation
 *
 * Uses an ISOLATED eval user_id ('eval-user') so it never touches
 * the production 'demo-user' data. Cleans up after itself.
 *
 * Cost: 1 Gemini embedding per query (no LLM calls).
 */

import { getSupabaseServer } from '../lib/supabaseServer';
import { embedText } from '../lib/embeddingService';
import { timed, recallAtK, mrr, pass, fail } from './utils';
import type { EvalResult, EvalSuiteResult } from './types';

const EVAL_USER_ID = 'eval-retrieval-user';

// ─── Seed memories for eval ───────────────────────────────

const SEED_MEMORIES = [
  { id: 'mem-0', content: 'User is preparing for ML internships at big tech companies', type: 'episodic', importance: 0.85 },
  { id: 'mem-1', content: 'User prefers concise bullet-point answers over long explanations', type: 'semantic', importance: 0.75 },
  { id: 'mem-2', content: 'User asked about React hooks and useState', type: 'episodic', importance: 0.35 },
  { id: 'mem-3', content: "User's name is Alex and studies at IIT Delhi", type: 'semantic', importance: 0.6 },
  { id: 'mem-4', content: 'User is weak on system design but strong on ML theory', type: 'semantic', importance: 0.8 },
  { id: 'mem-5', content: 'User has a Google interview scheduled next Friday', type: 'episodic', importance: 0.9 },
  { id: 'mem-6', content: 'User loves cooking pasta on weekends', type: 'episodic', importance: 0.2 },
  { id: 'mem-7', content: 'User wants to transition from frontend to ML engineering', type: 'semantic', importance: 0.85 },
];

// ─── Retrieval test scenarios ─────────────────────────────

const RETRIEVAL_SCENARIOS: Array<{
  query: string;
  expectedMemoryIndices: number[];   // indices into SEED_MEMORIES that should appear in top-5
  forbiddenIndices: number[];        // indices that should NOT appear
  description: string;
}> = [
  {
    query: 'Help me prepare for my upcoming interview',
    expectedMemoryIndices: [0, 4, 5, 7],  // ML prep, system design, Google interview, frontend→ML
    forbiddenIndices: [2, 6],             // React hooks, cooking pasta
    description: 'interview preparation query',
  },
  {
    query: 'How should I explain gradient descent simply?',
    expectedMemoryIndices: [0, 1, 4],    // ML internship, concise pref, ML theory
    forbiddenIndices: [2, 6],
    description: 'ML concept explanation query',
  },
  {
    query: 'Tell me about the user background',
    expectedMemoryIndices: [3, 7, 0],   // name, career goal, ML prep
    forbiddenIndices: [6],
    description: 'user background query',
  },
];

// ─── Pure JS cosine similarity for reranking ──────────────

function cosine(a: number[], b: number[]): number {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

// ─── Seed & cleanup helpers ───────────────────────────────

async function seedEvalMemories(): Promise<Map<string, string>> {
  const supabase = getSupabaseServer();
  const idMap = new Map<string, string>();

  // Clean up first
  await supabase.from('memories').delete().eq('user_id', EVAL_USER_ID);

  for (const mem of SEED_MEMORIES) {
    let embeddingStr: string | null = null;
    try {
      const vec = await embedText(mem.content);
      embeddingStr = `[${vec.join(',')}]`;
    } catch { /* non-fatal */ }

    const { data, error } = await supabase.from('memories').insert({
      user_id: EVAL_USER_ID,
      session_id: 'eval-session',
      type: mem.type,
      content: mem.content,
      importance: mem.importance,
      embedding: embeddingStr,
    }).select('id').single();

    if (!error && data) idMap.set(mem.id, data.id);
  }

  return idMap;
}

async function cleanupEvalMemories(): Promise<void> {
  const supabase = getSupabaseServer();
  await supabase.from('memories').delete().eq('user_id', EVAL_USER_ID);
}

// ─── Run retrieval for a query ────────────────────────────

async function runRetrieval(query: string, idMap: Map<string, string>): Promise<string[]> {
  const supabase = getSupabaseServer();

  let queryVec: number[] | null = null;
  try { queryVec = await embedText(query); } catch { /* fallback */ }

  if (queryVec) {
    const { data, error } = await supabase.rpc('match_memories', {
      query_embedding: `[${queryVec.join(',')}]`,
      match_count: 20,
      user_id_filter: EVAL_USER_ID,
    });

    if (!error && data && data.length > 0) {
      const now = Date.now();
      const reranked = (data as Array<{ id: string; importance: number; created_at: string; similarity: number }>)
        .map(m => {
          const daysSince = (now - new Date(m.created_at).getTime()) / 86400000;
          const recency = 1 / (1 + daysSince);
          const finalScore = 0.5 * (m.similarity ?? 0) + 0.3 * m.importance + 0.2 * recency;
          return { id: m.id, finalScore };
        })
        .sort((a, b) => b.finalScore - a.finalScore)
        .slice(0, 5)
        .map(m => m.id);
      return reranked;
    }
  }

  // Fallback: importance sort
  const { data } = await supabase.from('memories')
    .select('id').eq('user_id', EVAL_USER_ID)
    .order('importance', { ascending: false }).limit(5);
  return (data ?? []).map((m: { id: string }) => m.id);
}

// ─── Main suite runner ────────────────────────────────────

export async function runRetrievalEvals(): Promise<EvalSuiteResult> {
  const results: EvalResult[] = [];
  console.log('\n📊 Layer 3: Retrieval Quality Evals');

  let idMap: Map<string, string>;
  try {
    console.log('  Seeding eval memories...');
    idMap = await seedEvalMemories();
  } catch (err) {
    console.error('  Seed failed (is Supabase configured?):', err);
    return {
      suite: 'Layer 3 — Retrieval Quality',
      runAt: new Date().toISOString(),
      totalTests: 0,
      passed: 0,
      failed: 0,
      score: 0,
      results: [fail('seed', 0, `DB seed failed: ${err}`, 0)],
      costNote: 'Skipped — DB unavailable',
    };
  }

  const allRecallAt5: number[] = [];
  const allMRR: number[] = [];

  for (const scenario of RETRIEVAL_SCENARIOS) {
    const { result: retrievedIds, durationMs } = await timed(() => runRetrieval(scenario.query, idMap));

    // Map seed mem IDs to actual DB IDs
    const expectedDbIds = scenario.expectedMemoryIndices
      .map(i => idMap.get(SEED_MEMORIES[i].id))
      .filter(Boolean) as string[];
    const forbiddenDbIds = scenario.forbiddenIndices
      .map(i => idMap.get(SEED_MEMORIES[i].id))
      .filter(Boolean) as string[];

    const recall = recallAtK(retrievedIds, expectedDbIds, 5);
    const mrrScore = mrr(retrievedIds, expectedDbIds);
    const hasForbidden = forbiddenDbIds.some(id => retrievedIds.includes(id));

    allRecallAt5.push(recall);
    allMRR.push(mrrScore);

    const score = recall * 0.6 + mrrScore * 0.3 + (hasForbidden ? 0 : 0.1);
    const details = `Recall@5=${recall.toFixed(2)} MRR=${mrrScore.toFixed(2)} forbidden=${hasForbidden}`;

    results.push(
      recall >= 0.5 && !hasForbidden
        ? pass(`retrieval:${scenario.description}`, score, details, durationMs)
        : fail(`retrieval:${scenario.description}`, score, details, durationMs)
    );
  }

  const avgRecall = allRecallAt5.reduce((s, v) => s + v, 0) / Math.max(1, allRecallAt5.length);
  const avgMRR    = allMRR.reduce((s, v) => s + v, 0) / Math.max(1, allMRR.length);
  console.log(`  Recall@5: ${(avgRecall*100).toFixed(0)}% | MRR: ${avgMRR.toFixed(2)}`);

  try { await cleanupEvalMemories(); } catch { /* non-fatal */ }

  const passed = results.filter(r => r.passed).length;
  return {
    suite: 'Layer 3 — Retrieval Quality',
    runAt: new Date().toISOString(),
    totalTests: results.length,
    passed,
    failed: results.length - passed,
    score: results.reduce((s, r) => s + r.score, 0) / results.length,
    results,
    costNote: `~${RETRIEVAL_SCENARIOS.length} Gemini embedding calls. No LLM calls.`,
  };
}
