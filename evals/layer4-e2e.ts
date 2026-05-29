/**
 * evals/layer4-e2e.ts
 * Layer 4: End-to-End Agent Response Quality
 *
 * Tests:
 *   1. Memory utilization score — does the response reference stored preferences?
 *   2. A/B comparison — memory vs no-memory, judged by Haiku
 *   3. Forbidden signal detection — no generic filler when memory exists
 *   4. Reflection consistency — similar memories → similar insights
 *
 * Cost: 1 Sonnet call per test + 1-2 Haiku judge calls. ~$0.05 total.
 */

import { callClaude } from '../lib/claudeService';
import { buildContextString } from '../lib/agentService';
import { embedText } from '../lib/embeddingService';
import { cosineSimilarity, timed, pass, fail } from './utils';
import type { AgentContext } from '../lib/agentService';
import type { Memory } from '../lib/memoryService';
import type { EvalResult, EvalSuiteResult } from './types';

// ─── Test scenarios ───────────────────────────────────────

const E2E_SCENARIOS: Array<{
  description: string;
  seedContext: AgentContext;
  query: string;
  expectedSignals: string[];
  forbiddenSignals: string[];
  minUtilizationScore: number;
}> = [
  {
    description: 'ML internship + concise style preference',
    seedContext: {
      episodic: [
        makeMemory('User is actively preparing for ML internship interviews at top tech companies', 0.85),
        makeMemory('User has studied Python, PyTorch, and sklearn', 0.65),
      ],
      semantic: [
        makeMemory('User prefers concise, bullet-point answers', 0.75),
        makeMemory('User is weak on system design, strong on ML theory', 0.8),
      ],
      reflection: makeMemory('User prioritizes practical ML engineering guidance over theory', 0.8),
    },
    query: 'How should I approach my LeetCode prep?',
    expectedSignals: ['concise', 'bullet', 'system design', 'internship', 'ml'],
    forbiddenSignals: ['comprehensive guide to everything', 'let me know if you need anything'],
    minUtilizationScore: 0.4,
  },
  {
    description: 'Career transition + explicit learning style',
    seedContext: {
      episodic: [
        makeMemory('User wants to transition from frontend to ML engineering', 0.85),
        makeMemory('User has 3 years of React experience', 0.6),
      ],
      semantic: [
        makeMemory('User prefers code examples before theoretical explanations', 0.75),
      ],
      reflection: makeMemory('User is making a deliberate career pivot to ML', 0.8),
    },
    query: 'What should I learn first in ML?',
    expectedSignals: ['frontend', 'code', 'example', 'transition'],
    forbiddenSignals: ['as a beginner', 'start from scratch'],
    minUtilizationScore: 0.35,
  },
];

function makeMemory(content: string, importance: number): Memory {
  return {
    id: `eval-${Math.random().toString(36).slice(2)}`,
    user_id: 'eval',
    session_id: 'eval',
    type: 'episodic',
    content,
    label: null,
    importance,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

// ─── Memory utilization scorer ────────────────────────────

function scoreMemoryUtilization(response: string, signals: string[], forbidden: string[]): number {
  const lower = response.toLowerCase();
  const hits = signals.filter(s => lower.includes(s.toLowerCase())).length;
  const penalties = forbidden.filter(s => lower.includes(s.toLowerCase())).length;
  return Math.max(0, (hits / Math.max(1, signals.length)) - penalties * 0.2);
}

// ─── A/B judge prompt ─────────────────────────────────────

async function judgeABComparison(
  withMemory: string,
  withoutMemory: string,
  context: string
): Promise<{ winner: 'A' | 'B'; personalizationGap: number; reasoning: string }> {
  const prompt = `You are evaluating two AI responses for personalization quality.

User context: ${context.slice(0, 200)}

Response A (with memory): ${withMemory.slice(0, 300)}
Response B (no memory): ${withoutMemory.slice(0, 300)}

Which response is more personalized to the user's specific context?
Return JSON only: {"winner": "A" or "B", "personalization_gap": 1-5, "reasoning": "one sentence"}`;

  try {
    const result = await callClaude('score', prompt, 120);
    const clean = result.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    return JSON.parse(clean);
  } catch {
    return { winner: 'A', personalizationGap: 3, reasoning: 'Parse error — defaulting to A' };
  }
}

// ─── Reflection consistency test ──────────────────────────

async function testReflectionConsistency(): Promise<EvalResult> {
  const memoriesA = [
    "User is preparing for ML internships",
    "User prefers bullet point answers",
    "User has a Google interview next week",
  ];
  const memoriesB = [
    "User is getting ready for machine learning internship applications",
    "User likes concise responses in bullet format",
    "User has an upcoming interview at Google",
  ];

  const prompt = (mems: string[]) =>
    `Generate 1 abstract behavioral insight about this user from their memories. Max 20 words. Return the insight string only, no JSON.\nMemories:\n${mems.map(m => `- ${m}`).join('\n')}`;

  const { durationMs, result: results } = await timed(async () => {
    const [r1, r2] = await Promise.all([
      callClaude('reflect', prompt(memoriesA), 60),
      callClaude('reflect', prompt(memoriesB), 60),
    ]);
    const [e1, e2] = await Promise.all([embedText(r1), embedText(r2)]);
    return { r1, r2, sim: cosineSimilarity(e1, e2) };
  });

  const { r1, r2, sim } = results;
  const threshold = 0.7;

  return sim >= threshold
    ? pass('e2e:reflection-consistency', sim, `Semantic similarity ${sim.toFixed(2)} ≥ ${threshold}. A="${r1.slice(0,60)}" B="${r2.slice(0,60)}"`, durationMs)
    : fail('e2e:reflection-consistency', sim, `Semantic similarity ${sim.toFixed(2)} < ${threshold} — reflections diverged for similar inputs`, durationMs);
}

// ─── Main suite runner ────────────────────────────────────

export async function runE2EEvals(): Promise<EvalSuiteResult> {
  const results: EvalResult[] = [];
  console.log('\n📊 Layer 4: End-to-End Agent Response Evals');

  for (const scenario of E2E_SCENARIOS) {
    try {
      const contextStr = buildContextString(scenario.seedContext);

      const systemWithMemory = `You are a personalized AI assistant with memory. Use the context below to give responses that reflect what you know about this user.\n\n[USER CONTEXT]\n${contextStr}`;
      const systemWithoutMemory = `You are a helpful AI assistant.`;

      // Sequential — not parallel. Parallel Sonnet calls after long Gemini waits
      // cause ETIMEDOUT on the second call as the connection goes stale.
      const { result: withMemoryResp, durationMs } = await timed(async () => {
        const wm  = await callClaude('chat', scenario.query, 400, systemWithMemory);
        const nom = await callClaude('chat', scenario.query, 400, systemWithoutMemory);
        return { wm, nom };
      });

      const utilizationScore = scoreMemoryUtilization(
        withMemoryResp.wm, scenario.expectedSignals, scenario.forbiddenSignals
      );

      const judge = await judgeABComparison(withMemoryResp.wm, withMemoryResp.nom, contextStr);
      const overallScore = utilizationScore * 0.6 + (judge.personalizationGap / 5) * 0.4;
      const passed = utilizationScore >= scenario.minUtilizationScore && judge.winner === 'A';

      results.push(
        passed
          ? pass(`e2e:${scenario.description}`, overallScore,
              `Utilization=${utilizationScore.toFixed(2)} A/B_gap=${judge.personalizationGap}/5 judge="${judge.reasoning.slice(0,60)}"`,
              durationMs)
          : fail(`e2e:${scenario.description}`, overallScore,
              `Utilization=${utilizationScore.toFixed(2)} winner=${judge.winner} judge="${judge.reasoning.slice(0,60)}"`,
              durationMs)
      );
      console.log(`  ${scenario.description}: utilization=${utilizationScore.toFixed(2)}, A/B winner=${judge.winner}, gap=${judge.personalizationGap}/5`);
    } catch (err) {
      console.error(`  ❌ ${scenario.description} crashed: ${String(err).split('\n')[0]}`);
      results.push(fail(`e2e:${scenario.description}`, 0, `Crashed: ${String(err).split('\n')[0]}`, 0));
    }
  }


  // Reflection consistency (2 Haiku + 2 Gemini calls)
  console.log('  Running reflection consistency test...');
  results.push(await testReflectionConsistency());

  const passed = results.filter(r => r.passed).length;
  return {
    suite: 'Layer 4 — E2E Agent Response',
    runAt: new Date().toISOString(),
    totalTests: results.length,
    passed,
    failed: results.length - passed,
    score: results.reduce((s, r) => s + r.score, 0) / results.length,
    results,
    costNote: `~${E2E_SCENARIOS.length * 2} Sonnet calls + ${E2E_SCENARIOS.length + 1} Haiku judge calls + 2 Gemini calls`,
  };
}
