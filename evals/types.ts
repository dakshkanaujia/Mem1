/**
 * evals/types.ts
 * Shared types across all eval layers.
 */

export interface EvalResult {
  name: string;
  passed: boolean;
  score: number;       // 0.0 – 1.0
  details: string;
  durationMs: number;
}

export interface EvalSuiteResult {
  suite: string;
  runAt: string;
  totalTests: number;
  passed: number;
  failed: number;
  score: number;       // avg across tests
  results: EvalResult[];
  costNote?: string;
}

export interface BenchmarkReport {
  runAt: string;
  importanceMAE: number;
  heuristicHitRate: number;
  haikuCallRate: number;
  semanticPrecision: number;
  semanticRecall: number;
  retrievalRecallAt5: number;
  retrievalMRR: number;
  reflectionAvgUtility: number;
  e2eMemoryUtilization: number;
  suites: EvalSuiteResult[];
}
