/**
 * evals/utils.ts
 * Shared helper functions across all eval layers.
 */

import * as fs from 'fs';
import * as path from 'path';
import type { EvalResult } from './types';

// ─── Timing wrapper ──────────────────────────────────────

export async function timed<T>(fn: () => Promise<T>): Promise<{ result: T; durationMs: number }> {
  const start = Date.now();
  const result = await fn();
  return { result, durationMs: Date.now() - start };
}

// ─── Cosine similarity (pure JS, no external dep) ────────

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('Vector length mismatch');
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

// ─── Recall@K ────────────────────────────────────────────

export function recallAtK(
  retrieved: string[],
  relevant: string[],
  k: number
): number {
  if (relevant.length === 0) return 1.0;
  const topK = new Set(retrieved.slice(0, k));
  const hits = relevant.filter(r => topK.has(r)).length;
  return hits / relevant.length;
}

// ─── Mean Reciprocal Rank ─────────────────────────────────

export function mrr(retrieved: string[], relevant: string[]): number {
  const relevantSet = new Set(relevant);
  for (let i = 0; i < retrieved.length; i++) {
    if (relevantSet.has(retrieved[i])) return 1 / (i + 1);
  }
  return 0;
}

// ─── Mean Absolute Error ──────────────────────────────────

export function mae(predicted: number[], actual: number[]): number {
  if (predicted.length !== actual.length) throw new Error('Length mismatch');
  return predicted.reduce((sum, p, i) => sum + Math.abs(p - actual[i]), 0) / predicted.length;
}

// ─── Result builder ───────────────────────────────────────

export function pass(name: string, score: number, details: string, durationMs: number): EvalResult {
  return { name, passed: true, score, details, durationMs };
}

export function fail(name: string, score: number, details: string, durationMs: number): EvalResult {
  return { name, passed: false, score, details, durationMs };
}

// ─── Results persistence ──────────────────────────────────

export function saveResults(report: object): string {
  const dir = path.join(process.cwd(), 'evals', 'results');
  fs.mkdirSync(dir, { recursive: true });
  const filename = `eval-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const filepath = path.join(dir, filename);
  fs.writeFileSync(filepath, JSON.stringify(report, null, 2));
  return filepath;
}

export function loadLatestResults(): object | null {
  const dir = path.join(process.cwd(), 'evals', 'results');
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .sort()
    .reverse();
  if (files.length === 0) return null;
  return JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf-8'));
}

export function loadAllResults(): object[] {
  const dir = path.join(process.cwd(), 'evals', 'results');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .sort()
    .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')));
}

// ─── Console table formatting ─────────────────────────────

export function printResults(results: EvalResult[]): void {
  const rows = results.map(r => ({
    Test: r.name,
    Status: r.passed ? '✅ PASS' : '❌ FAIL',
    Score: (r.score * 100).toFixed(1) + '%',
    Duration: r.durationMs + 'ms',
    Details: r.details.slice(0, 60),
  }));
  console.table(rows);
}
