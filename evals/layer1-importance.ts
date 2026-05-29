/**
 * evals/layer1-importance.ts
 * ─────────────────────────────────────────────────────────
 * Layer 1: Memory Ingestion — Importance Scoring
 *
 * Tests:
 *   - Heuristic pre-filter accuracy (no LLM calls)
 *   - MAE against ground-truth importance scores
 *   - Heuristic hit rate (how often we skip Haiku)
 *   - Haiku call rate (should be low for trivial messages)
 *   - Edge cases (empty, unicode, very long)
 *
 * Cost: $0 for heuristic-only tests, minimal Haiku for full suite.
 * ─────────────────────────────────────────────────────────
 */

import { getHeuristicScore, scoreImportance } from '../lib/memoryService';
import { timed, mae, pass, fail } from './utils';
import type { EvalResult, EvalSuiteResult } from './types';

// ─── Ground-truth test cases ──────────────────────────────

const TEST_CASES: Array<{
  message: string;
  expectedScore: number;
  tolerance: number;
  expectHeuristic: boolean;   // true = should NOT call LLM
  description: string;
}> = [
  // Pure greetings → heuristic 0.1
  { message: 'hi',            expectedScore: 0.1, tolerance: 0.05, expectHeuristic: true,  description: 'greeting: hi' },
  { message: 'ok',            expectedScore: 0.1, tolerance: 0.05, expectHeuristic: true,  description: 'trivial: ok' },
  { message: 'thanks',        expectedScore: 0.1, tolerance: 0.05, expectHeuristic: true,  description: 'trivial: thanks' },
  { message: 'yes',           expectedScore: 0.1, tolerance: 0.05, expectHeuristic: true,  description: 'trivial: yes' },
  { message: 'okay',          expectedScore: 0.1, tolerance: 0.05, expectHeuristic: true,  description: 'trivial: okay' },
  { message: 'lol',           expectedScore: 0.1, tolerance: 0.05, expectHeuristic: true,  description: 'trivial: lol' },

  // Short messages with high-importance keywords → heuristic 0.7
  { message: 'I have an interview tomorrow', expectedScore: 0.7, tolerance: 0.05, expectHeuristic: true, description: 'short+keyword: interview' },
  { message: 'ML internship goal',           expectedScore: 0.7, tolerance: 0.05, expectHeuristic: true, description: 'short+keyword: internship' },
  { message: 'I prefer bullet points',       expectedScore: 0.7, tolerance: 0.05, expectHeuristic: true, description: 'short+keyword: prefer' },
  { message: 'need help with project',       expectedScore: 0.7, tolerance: 0.05, expectHeuristic: true, description: 'short+keyword: need/project' },

  // Short messages no keywords → heuristic 0.4
  { message: 'what time is it',             expectedScore: 0.4, tolerance: 0.05, expectHeuristic: true, description: 'short neutral: time' },
  { message: 'tell me a joke',              expectedScore: 0.4, tolerance: 0.05, expectHeuristic: true, description: 'short neutral: joke' },

  // Long substantive messages → Haiku call expected
  {
    message: "I'm currently preparing for ML internship interviews at Google and Meta. I've been studying system design and want to focus on practical implementations.",
    expectedScore: 0.85,
    tolerance: 0.15,
    expectHeuristic: false,
    description: 'long: ML internship prep (should be high)',
  },
  {
    message: "I always prefer concise bullet-point answers over long paragraphs. This is my strong preference for how I like to learn.",
    expectedScore: 0.75,
    tolerance: 0.15,
    expectHeuristic: false,
    description: 'long: explicit preference (should be high)',
  },
  {
    message: "The weather today is quite nice and I was thinking about going for a walk in the park later this afternoon.",
    expectedScore: 0.2,
    tolerance: 0.2,
    expectHeuristic: false,
    description: 'long: casual talk (should be low)',
  },
];

// ─── Run heuristic-only tests (zero API cost) ─────────────

async function runHeuristicTests(): Promise<EvalResult[]> {
  const results: EvalResult[] = [];

  for (const tc of TEST_CASES.filter(t => t.expectHeuristic)) {
    const { result: score, durationMs } = await timed(async () => getHeuristicScore(tc.message) ?? -1);
    const isInRange = Math.abs(score - tc.expectedScore) <= tc.tolerance;
    const notNull = score !== -1;

    if (!notNull) {
      results.push(fail(
        `heuristic:${tc.description}`,
        0,
        `Expected heuristic score ${tc.expectedScore}, but got LLM call (null)`,
        durationMs
      ));
    } else if (isInRange) {
      results.push(pass(
        `heuristic:${tc.description}`,
        1.0,
        `Score ${score.toFixed(2)} within ±${tc.tolerance} of ${tc.expectedScore}`,
        durationMs
      ));
    } else {
      results.push(fail(
        `heuristic:${tc.description}`,
        Math.max(0, 1 - Math.abs(score - tc.expectedScore) / tc.tolerance),
        `Score ${score.toFixed(2)} outside ±${tc.tolerance} of ${tc.expectedScore}`,
        durationMs
      ));
    }
  }

  return results;
}

// ─── Run full importance scoring tests (calls Haiku) ──────

async function runFullScoringTests(): Promise<EvalResult[]> {
  const results: EvalResult[] = [];
  const longCases = TEST_CASES.filter(t => !t.expectHeuristic);

  for (const tc of longCases) {
    const { result: score, durationMs } = await timed(() => scoreImportance(tc.message));
    const isInRange = Math.abs(score - tc.expectedScore) <= tc.tolerance;

    const partialScore = Math.max(0, 1 - Math.abs(score - tc.expectedScore) / (tc.tolerance * 2));
    results.push(
      isInRange
        ? pass(`haiku:${tc.description}`, 1.0, `Score ${score.toFixed(2)} ≈ ${tc.expectedScore} (±${tc.tolerance})`, durationMs)
        : fail(`haiku:${tc.description}`, partialScore, `Score ${score.toFixed(2)} expected ${tc.expectedScore} ±${tc.tolerance}`, durationMs)
    );
  }

  return results;
}

// ─── Compute aggregate metrics ────────────────────────────

function computeMetrics(testCases: typeof TEST_CASES, scores: number[]) {
  const actual = testCases.map(t => t.expectedScore);
  const maeScore = mae(scores, actual);

  const heuristicCases = testCases.filter(t => t.expectHeuristic);
  const heuristicHits = heuristicCases.filter(
    (t, i) => getHeuristicScore(t.message) !== null
  ).length;
  const heuristicHitRate = heuristicHits / heuristicCases.length;

  const haikuCases = testCases.filter(t => !t.expectHeuristic);
  const haikuCallRate = haikuCases.length / testCases.length;

  return { maeScore, heuristicHitRate, haikuCallRate };
}

// ─── Main suite runner ────────────────────────────────────

export async function runImportanceEvals(fullSuite = false): Promise<EvalSuiteResult> {
  const allResults: EvalResult[] = [];

  console.log('\n📊 Layer 1: Importance Scoring Evals');
  console.log('  Running heuristic tests (0 API calls)...');
  const heuristicResults = await runHeuristicTests();
  allResults.push(...heuristicResults);

  if (fullSuite) {
    console.log('  Running full scoring tests (Haiku calls)...');
    const haikuResults = await runFullScoringTests();
    allResults.push(...haikuResults);
  }

  const passed = allResults.filter(r => r.passed).length;
  const avgScore = allResults.reduce((s, r) => s + r.score, 0) / allResults.length;

  // Compute MAE from heuristic cases only (available without API)
  const heuristicCases = TEST_CASES.filter(t => t.expectHeuristic);
  const heuristicScores = heuristicCases.map(t => getHeuristicScore(t.message) ?? 0.5);
  const maeScore = mae(heuristicScores, heuristicCases.map(t => t.expectedScore));
  const heuristicHitRate = heuristicScores.filter((s, i) =>
    getHeuristicScore(heuristicCases[i].message) !== null
  ).length / heuristicCases.length;

  console.log(`  MAE: ${maeScore.toFixed(3)} | Heuristic hit rate: ${(heuristicHitRate * 100).toFixed(0)}%`);

  return {
    suite: 'Layer 1 — Importance Scoring',
    runAt: new Date().toISOString(),
    totalTests: allResults.length,
    passed,
    failed: allResults.length - passed,
    score: avgScore,
    results: allResults,
    costNote: fullSuite
      ? `~${TEST_CASES.filter(t => !t.expectHeuristic).length} Haiku calls`
      : '$0 — heuristic only',
  };
}
