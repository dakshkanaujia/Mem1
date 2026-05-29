/**
 * evals/layer2-semantic.ts
 * Layer 2: Semantic Extraction — Precision, Recall, Label Quality
 *
 * Cost: ~1 Haiku call per test case. Embedding calls for label quality.
 */

import { classifySemantic } from '../lib/memoryService';
import { embedText } from '../lib/embeddingService';
import { cosineSimilarity, timed, pass, fail } from './utils';
import type { EvalResult, EvalSuiteResult } from './types';

const TEST_CASES: Array<{
  message: string;
  context: string[];
  shouldExtract: boolean;
  expectedLabel?: string;
  description: string;
}> = [
  { message: 'I always prefer seeing code examples before theory', context: [], shouldExtract: true, expectedLabel: 'prefers code-first explanations', description: 'explicit preference: code-first' },
  { message: "I hate long intros — get to the point", context: [], shouldExtract: true, expectedLabel: 'prefers concise direct answers', description: 'explicit preference: concise' },
  { message: "I'm preparing for ML internship interviews at Google", context: [], shouldExtract: true, expectedLabel: 'preparing for ML internship', description: 'explicit goal: ML internship' },
  { message: "I'm weak on system design but strong on algorithms", context: [], shouldExtract: true, expectedLabel: 'skill gap: system design', description: 'stable trait: skill profile' },
  { message: "I never want to work in frontend again", context: [], shouldExtract: true, expectedLabel: 'dislikes frontend development', description: 'explicit aversion: frontend' },
  { message: "what's the weather like today", context: [], shouldExtract: false, description: 'casual question: weather' },
  { message: "can you explain what gradient descent is", context: [], shouldExtract: false, description: 'knowledge question' },
  { message: "thanks that makes sense", context: [], shouldExtract: false, description: 'filler: acknowledgment' },
  { message: "write me a python function to sort a list", context: [], shouldExtract: false, description: 'task request: code' },
];

export async function runSemanticEvals(): Promise<EvalSuiteResult> {
  const results: EvalResult[] = [];
  let tp = 0, fp = 0, tn = 0, fn = 0;
  const labelScores: number[] = [];

  console.log('\n📊 Layer 2: Semantic Extraction Evals');

  for (const tc of TEST_CASES) {
    const { result: extracted, durationMs } = await timed(() =>
      classifySemantic(tc.message, tc.context)
    );
    const wasExtracted = extracted !== null;

    if (tc.shouldExtract && wasExtracted) {
      tp++;
      let labelScore = 0.5;
      if (tc.expectedLabel && extracted!.label) {
        try {
          const [e1, e2] = await Promise.all([embedText(extracted!.label), embedText(tc.expectedLabel)]);
          labelScore = cosineSimilarity(e1, e2);
          labelScores.push(labelScore);
        } catch { /* non-fatal */ }
      }
      results.push(pass(`semantic:${tc.description}`, 0.5 + labelScore * 0.5,
        `label="${extracted!.label}" sim=${labelScore.toFixed(2)} conf=${extracted!.confidence.toFixed(2)}`, durationMs));
    } else if (tc.shouldExtract && !wasExtracted) {
      fn++;
      results.push(fail(`semantic:${tc.description}`, 0, 'Expected extraction but got null', durationMs));
    } else if (!tc.shouldExtract && !wasExtracted) {
      tn++;
      results.push(pass(`semantic:${tc.description}`, 1.0, 'Correctly not extracted', durationMs));
    } else {
      fp++;
      results.push(fail(`semantic:${tc.description}`, 0,
        `False positive: label="${extracted!.label}" conf=${extracted!.confidence.toFixed(2)}`, durationMs));
    }
  }

  const precision = tp / Math.max(1, tp + fp);
  const recall    = tp / Math.max(1, tp + fn);
  const f1        = 2 * precision * recall / Math.max(0.001, precision + recall);
  console.log(`  Precision: ${(precision*100).toFixed(0)}% | Recall: ${(recall*100).toFixed(0)}% | F1: ${(f1*100).toFixed(0)}%`);

  const passed = results.filter(r => r.passed).length;
  return {
    suite: 'Layer 2 — Semantic Extraction',
    runAt: new Date().toISOString(),
    totalTests: results.length,
    passed,
    failed: results.length - passed,
    score: results.reduce((s, r) => s + r.score, 0) / results.length,
    results,
    costNote: `~${TEST_CASES.length} Haiku + ${TEST_CASES.filter(t=>t.shouldExtract).length * 2} Gemini calls`,
  };
}
