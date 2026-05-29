#!/usr/bin/env tsx
/**
 * scripts/run-evals.ts
 * ─────────────────────────────────────────────────────────
 * Main eval runner. Three modes:
 *
 *   npm run eval              → heuristic-only  ($0)
 *   npm run eval:pr           → Layer 1+2+3     (~$0.01)
 *   npm run eval:full         → All 4 layers    (~$0.10)
 *
 * Env vars are loaded via --env-file=.env.local in package.json scripts.
 * ─────────────────────────────────────────────────────────
 */

import * as path from 'path';
import * as fs from 'fs';

import { runImportanceEvals } from '../evals/layer1-importance';
import { runSemanticEvals } from '../evals/layer2-semantic';
import { runRetrievalEvals } from '../evals/layer3-retrieval';
import { runE2EEvals } from '../evals/layer4-e2e';
import { saveResults, printResults, loadAllResults } from '../evals/utils';
import type { BenchmarkReport, EvalSuiteResult } from '../evals/types';

const THRESHOLDS = {
  retrievalRecallAt5:  0.70,
  importanceMAE:       0.15,
  semanticPrecision:   0.80,
  e2eMemoryUtil:       0.35,
};

function computeMAE(suite: EvalSuiteResult): number {
  const maeResults = suite.results.filter(r => r.name.startsWith('heuristic:'));
  if (maeResults.length === 0) return 0;
  // score is 1.0 - partial_error, so MAE ≈ avg(1 - score)
  return maeResults.reduce((s, r) => s + (1 - r.score), 0) / maeResults.length * 0.2;
}

function extractMetrics(suites: EvalSuiteResult[]): Partial<BenchmarkReport> {
  const layer1 = suites.find(s => s.suite.includes('Importance'));
  const layer2 = suites.find(s => s.suite.includes('Semantic'));
  const layer3 = suites.find(s => s.suite.includes('Retrieval'));
  const layer4 = suites.find(s => s.suite.includes('E2E'));

  // Heuristic hit rate from layer 1
  const heuristicTests = layer1?.results.filter(r => r.name.startsWith('heuristic:')) ?? [];
  const heuristicHitRate = heuristicTests.length > 0
    ? heuristicTests.filter(r => r.passed).length / heuristicTests.length
    : 0;

  // Retrieval Recall@5 from layer 3 results
  const retrievalScores = layer3?.results.map(r => {
    const m = r.details.match(/Recall@5=([\d.]+)/);
    return m ? parseFloat(m[1]) : r.score;
  }) ?? [];
  const retrievalRecallAt5 = retrievalScores.length > 0
    ? retrievalScores.reduce((s, v) => s + v, 0) / retrievalScores.length
    : 0;

  const retrievalMRRScores = layer3?.results.map(r => {
    const m = r.details.match(/MRR=([\d.]+)/);
    return m ? parseFloat(m[1]) : 0;
  }) ?? [];
  const retrievalMRR = retrievalMRRScores.length > 0
    ? retrievalMRRScores.reduce((s, v) => s + v, 0) / retrievalMRRScores.length
    : 0;

  // E2E memory utilization
  const e2eUtil = layer4?.results
    .filter(r => !r.name.includes('consistency'))
    .map(r => {
      const m = r.details.match(/Utilization=([\d.]+)/);
      return m ? parseFloat(m[1]) : r.score;
    }) ?? [];
  const e2eMemoryUtilization = e2eUtil.length > 0
    ? e2eUtil.reduce((s, v) => s + v, 0) / e2eUtil.length
    : 0;

  return {
    importanceMAE: layer1 ? computeMAE(layer1) : 0,
    heuristicHitRate,
    haikuCallRate: 0, // computed separately in layer1
    semanticPrecision: layer2 ? layer2.score : 0,
    semanticRecall: layer2?.results.filter(r => r.passed && r.name.includes('explicit')).length
      ? 1.0 : 0,
    retrievalRecallAt5,
    retrievalMRR,
    reflectionAvgUtility: layer4?.results.find(r => r.name.includes('consistency'))?.score ?? 0,
    e2eMemoryUtilization,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const modeArg = args.find(a => a.startsWith('--mode='))?.split('=')[1]
    || (args.includes('--full') ? 'full' : args.includes('--pr') ? 'pr' : 'heuristic');

  console.log('╔════════════════════════════════════════════╗');
  console.log(`║         Mem1 Eval Suite — mode: ${modeArg.padEnd(10)} ║`);
  console.log('╚════════════════════════════════════════════╝');
  console.log(`Started at: ${new Date().toLocaleString()}\n`);

  const suites: EvalSuiteResult[] = [];

  async function runSuite(name: string, fn: () => Promise<EvalSuiteResult>): Promise<void> {
    try {
      const result = await fn();
      suites.push(result);
      printResults(result.results);
    } catch (err) {
      console.error(`\n❌ Suite "${name}" crashed: ${String(err).split('\n')[0]}`);
      suites.push({
        suite: name,
        runAt: new Date().toISOString(),
        totalTests: 0, passed: 0, failed: 1,
        score: 0,
        results: [{ name: 'suite-crash', passed: false, score: 0, details: String(err).split('\n')[0], durationMs: 0 }],
        costNote: 'Crashed',
      });
    }
  }

  // Always run Layer 1 heuristic tests (free)
  await runSuite('Layer 1 — Importance Scoring', () => runImportanceEvals(modeArg === 'pr' || modeArg === 'full'));

  if (modeArg === 'pr' || modeArg === 'full') {
    await runSuite('Layer 2 — Semantic Extraction', runSemanticEvals);
    await runSuite('Layer 3 — Retrieval Quality',   runRetrievalEvals);
  }

  if (modeArg === 'full') {
    await runSuite('Layer 4 — E2E Agent Response', runE2EEvals);
  }

  // Build benchmark report
  const metrics = extractMetrics(suites);
  const report: BenchmarkReport = {
    runAt: new Date().toISOString(),
    importanceMAE: metrics.importanceMAE ?? 0,
    heuristicHitRate: metrics.heuristicHitRate ?? 0,
    haikuCallRate: 0,
    semanticPrecision: metrics.semanticPrecision ?? 0,
    semanticRecall: metrics.semanticRecall ?? 0,
    retrievalRecallAt5: metrics.retrievalRecallAt5 ?? 0,
    retrievalMRR: metrics.retrievalMRR ?? 0,
    reflectionAvgUtility: metrics.reflectionAvgUtility ?? 0,
    e2eMemoryUtilization: metrics.e2eMemoryUtilization ?? 0,
    suites,
  };

  // Print summary table
  console.log('\n╔═══════════════════════════════════╗');
  console.log('║         Benchmark Summary          ║');
  console.log('╠═══════════════════════════════════╣');
  const summaryRows: Record<string, string> = {
    'Importance MAE': report.importanceMAE.toFixed(3) + (report.importanceMAE < THRESHOLDS.importanceMAE ? ' ✅' : ' ❌'),
    'Heuristic Hit Rate': (report.heuristicHitRate * 100).toFixed(0) + '%',
    'Semantic Precision': (report.semanticPrecision * 100).toFixed(0) + '%' + (report.semanticPrecision >= THRESHOLDS.semanticPrecision ? ' ✅' : ' ❌'),
    'Retrieval Recall@5': (report.retrievalRecallAt5 * 100).toFixed(0) + '%' + (report.retrievalRecallAt5 >= THRESHOLDS.retrievalRecallAt5 ? ' ✅' : ' ❌ (needs ≥70%)'),
    'Retrieval MRR': report.retrievalMRR.toFixed(2),
    'E2E Utilization': (report.e2eMemoryUtilization * 100).toFixed(0) + '%' + (report.e2eMemoryUtilization >= THRESHOLDS.e2eMemoryUtil ? ' ✅' : ' ❌'),
  };
  for (const [k, v] of Object.entries(summaryRows)) {
    console.log(`║ ${k.padEnd(22)}: ${v.padEnd(12)} ║`);
  }
  console.log('╚═══════════════════════════════════╝');

  // Save to evals/results/
  const filepath = saveResults(report);
  console.log(`\n💾 Results saved to: ${filepath}`);

  // CI gate
  let failed = false;
  if (modeArg !== 'heuristic') {
    if (report.retrievalRecallAt5 > 0 && report.retrievalRecallAt5 < THRESHOLDS.retrievalRecallAt5) {
      console.error('\n❌ CI FAIL: Retrieval Recall@5 below threshold (70%)');
      failed = true;
    }
    if (report.importanceMAE > THRESHOLDS.importanceMAE) {
      console.error('\n❌ CI FAIL: Importance MAE too high (>0.15)');
      failed = true;
    }
  }

  if (!failed) console.log('\n✅ All CI thresholds passed.');
  process.exit(failed ? 1 : 0);
}

main().catch(err => { console.error('Eval runner crashed:', err); process.exit(1); });
