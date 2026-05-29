'use client';

import { useState, useEffect } from 'react';
import type { BenchmarkReport, EvalSuiteResult, EvalResult } from '@/evals/types';

// ─── Metric card ──────────────────────────────────────────

function MetricCard({
  label, value, unit = '', threshold, invert = false, description,
}: {
  label: string; value: number; unit?: string; threshold?: number;
  invert?: boolean; description?: string;
}) {
  const pct = unit === '%' ? value * 100 : value;
  const passing = threshold !== undefined
    ? (invert ? value < threshold : value >= threshold)
    : true;
  const color = threshold === undefined ? 'var(--accent-blue)'
    : passing ? 'var(--accent-green)' : '#ef4444';

  return (
    <div style={{
      padding: '16px 18px',
      background: 'var(--bg-surface)',
      border: `1px solid ${passing ? 'var(--border)' : 'rgba(239,68,68,0.3)'}`,
      borderRadius: 12,
      display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        {label}
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color, lineHeight: 1 }}>
        {unit === '%' ? pct.toFixed(1) + '%'
          : unit === 'float' ? value.toFixed(3)
          : pct.toFixed(2)}
      </div>
      {threshold !== undefined && (
        <div style={{ fontSize: 11, color: passing ? 'var(--accent-green)' : '#ef4444' }}>
          {passing ? '✅ Passing' : `❌ Below threshold (${invert ? '<' : '≥'}${unit === '%' ? (threshold * 100).toFixed(0) + '%' : threshold})`}
        </div>
      )}
      {description && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>{description}</div>
      )}
    </div>
  );
}

// ─── Suite results accordion ──────────────────────────────

function SuiteCard({ suite }: { suite: EvalSuiteResult }) {
  const [open, setOpen] = useState(false);
  const passRate = suite.passed / Math.max(1, suite.totalTests);

  return (
    <div style={{
      border: '1px solid var(--border)',
      borderRadius: 12,
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div
        onClick={() => setOpen(o => !o)}
        style={{
          padding: '14px 18px',
          background: 'var(--bg-surface)',
          cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 12,
          userSelect: 'none',
        }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
          style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s', flexShrink: 0, color: 'var(--text-muted)' }}>
          <polyline points="9 18 15 12 9 6"/>
        </svg>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{suite.suite}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            {suite.passed}/{suite.totalTests} passed · avg score {(suite.score * 100).toFixed(0)}% · {suite.costNote}
          </div>
        </div>
        {/* Pass rate bar */}
        <div style={{ width: 80, height: 4, borderRadius: 99, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
          <div style={{
            width: `${passRate * 100}%`, height: '100%', borderRadius: 99,
            background: passRate >= 0.8 ? 'var(--accent-green)' : passRate >= 0.5 ? '#f59e0b' : '#ef4444',
          }} />
        </div>
        <span style={{
          fontSize: 12, fontWeight: 700,
          color: passRate >= 0.8 ? 'var(--accent-green)' : passRate >= 0.5 ? '#f59e0b' : '#ef4444',
          minWidth: 36, textAlign: 'right',
        }}>
          {(passRate * 100).toFixed(0)}%
        </span>
      </div>

      {/* Expanded test list */}
      {open && (
        <div style={{ background: 'var(--bg-base)', padding: '4px 0' }}>
          {suite.results.map((r, i) => (
            <TestRow key={i} result={r} />
          ))}
        </div>
      )}
    </div>
  );
}

function TestRow({ result }: { result: EvalResult }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: 10,
      padding: '8px 18px',
      borderBottom: '1px solid var(--border)',
      fontSize: 12,
    }}>
      <span style={{ color: result.passed ? 'var(--accent-green)' : '#ef4444', flexShrink: 0, marginTop: 1 }}>
        {result.passed ? '✅' : '❌'}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 500, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
          {result.name}
        </div>
        <div style={{ color: 'var(--text-muted)', marginTop: 2, wordBreak: 'break-word' }}>
          {result.details}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
        <span style={{
          fontWeight: 700, fontSize: 11,
          color: result.score >= 0.8 ? 'var(--accent-green)' : result.score >= 0.5 ? '#f59e0b' : '#ef4444',
        }}>
          {(result.score * 100).toFixed(0)}%
        </span>
        <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>{result.durationMs}ms</span>
      </div>
    </div>
  );
}

// ─── Trend sparkline (mini canvas) ───────────────────────

function Sparkline({ values, color = 'var(--accent-blue)' }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 80, h = 28;
  const pts = values.map((v, i) => ({
    x: (i / (values.length - 1)) * w,
    y: h - ((v - min) / range) * h,
  }));
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <svg width={w} height={h} style={{ display: 'block' }}>
      <path d={d} stroke={color} strokeWidth="1.5" fill="none" />
      <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r="2.5" fill={color} />
    </svg>
  );
}

// ─── Run history table ────────────────────────────────────

function HistoryTable({ history }: { history: BenchmarkReport[] }) {
  if (history.length <= 1) return null;

  return (
    <div style={{
      background: 'var(--bg-surface)',
      border: '1px solid var(--border)',
      borderRadius: 12,
      overflow: 'hidden',
    }}>
      <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 600, fontSize: 13 }}>
        📈 Trend History ({history.length} runs)
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {['Run', 'Recall@5', 'Importance MAE', 'Semantic P', 'E2E Util', 'Trend'].map(h => (
                <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.slice(0, 10).map((r, i) => (
              <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>
                  {new Date(r.runAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </td>
                <td style={{ padding: '8px 12px', color: r.retrievalRecallAt5 >= 0.7 ? 'var(--accent-green)' : '#ef4444' }}>
                  {(r.retrievalRecallAt5 * 100).toFixed(0)}%
                </td>
                <td style={{ padding: '8px 12px', color: r.importanceMAE < 0.15 ? 'var(--accent-green)' : '#ef4444' }}>
                  {r.importanceMAE.toFixed(3)}
                </td>
                <td style={{ padding: '8px 12px' }}>{(r.semanticPrecision * 100).toFixed(0)}%</td>
                <td style={{ padding: '8px 12px' }}>{(r.e2eMemoryUtilization * 100).toFixed(0)}%</td>
                <td style={{ padding: '8px 12px' }}>
                  {i === 0 ? <span style={{ color: 'var(--accent-blue)', fontSize: 10 }}>← latest</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Sparklines */}
      <div style={{
        padding: '14px 18px', borderTop: '1px solid var(--border)',
        display: 'flex', gap: 24, alignItems: 'center',
      }}>
        {[
          { label: 'Recall@5', values: history.map(r => r.retrievalRecallAt5), color: 'var(--accent-blue)' },
          { label: 'MAE', values: history.map(r => r.importanceMAE), color: '#f59e0b' },
          { label: 'E2E Util', values: history.map(r => r.e2eMemoryUtilization), color: 'var(--accent-green)' },
        ].map(({ label, values, color }) => (
          <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{label}</span>
            <Sparkline values={[...values].reverse()} color={color} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────

export default function EvalsPage() {
  const [data, setData] = useState<{ results: BenchmarkReport[]; latest: BenchmarkReport | null } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/evals/results')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const latest = data?.latest;
  const history = data?.results ?? [];

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-base)',
      color: 'var(--text-primary)',
      fontFamily: "'Inter', sans-serif",
    }}>
      {/* Header */}
      <header style={{
        padding: '0 32px',
        height: 56,
        borderBottom: '1px solid var(--border)',
        background: 'var(--bg-surface)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <a href="/" style={{
            display: 'flex', alignItems: 'center', gap: 8,
            textDecoration: 'none', color: 'var(--text-secondary)',
            fontSize: 13,
          }}>
            ← Back to App
          </a>
          <div style={{ width: 1, height: 16, background: 'var(--border)' }} />
          <span style={{ fontWeight: 700, fontSize: 15 }}>Mem1 Evals</span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-elevated)', padding: '2px 8px', borderRadius: 99 }}>
            Benchmarking Dashboard
          </span>
        </div>
        {latest && (
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Last run: {new Date(latest.runAt).toLocaleString()}
          </span>
        )}
      </header>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '32px 24px' }}>

        {loading && (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 80 }}>
            Loading results...
          </div>
        )}

        {!loading && !latest && (
          <div style={{
            textAlign: 'center', padding: 80,
            border: '1px dashed var(--border)', borderRadius: 16,
          }}>
            <div style={{ fontSize: 40, marginBottom: 16 }}>🧪</div>
            <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 8 }}>No eval results yet</div>
            <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 24, maxWidth: 400, margin: '0 auto 24px' }}>
              Run the eval suite to see benchmarks here. Results are saved to <code>evals/results/</code>.
            </div>
            <div style={{
              background: 'var(--bg-elevated)', border: '1px solid var(--border)',
              borderRadius: 10, padding: 16, textAlign: 'left', display: 'inline-block',
              fontFamily: 'JetBrains Mono, monospace', fontSize: 12, color: 'var(--accent-green)',
            }}>
              <div style={{ color: 'var(--text-muted)', marginBottom: 8 }}># Run from project root:</div>
              <div>npm run eval          <span style={{ color: 'var(--text-muted)' }}># free, heuristic only</span></div>
              <div>npm run eval:pr       <span style={{ color: 'var(--text-muted)' }}># ~$0.01, layers 1-3</span></div>
              <div>npm run eval:full     <span style={{ color: 'var(--text-muted)' }}># ~$0.10, all 4 layers</span></div>
            </div>
          </div>
        )}

        {latest && (
          <>
            {/* Key metrics grid */}
            <div style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 14, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Key Metrics
              </h2>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
                gap: 12,
              }}>
                <MetricCard label="Retrieval Recall@5" value={latest.retrievalRecallAt5} unit="%" threshold={0.7} description="Top metric — bad retrieval breaks everything" />
                <MetricCard label="Retrieval MRR" value={latest.retrievalMRR} unit="float" description="Mean reciprocal rank of most relevant memory" />
                <MetricCard label="Importance MAE" value={latest.importanceMAE} unit="float" threshold={0.15} invert description="Lower is better. >0.15 = scoring drift" />
                <MetricCard label="Heuristic Hit Rate" value={latest.heuristicHitRate} unit="%" description="% of messages resolved without any LLM call" />
                <MetricCard label="Semantic Precision" value={latest.semanticPrecision} unit="%" threshold={0.8} description="% of extracted semantics that are correct" />
                <MetricCard label="E2E Utilization" value={latest.e2eMemoryUtilization} unit="%" threshold={0.35} description="Did the agent actually use stored memories?" />
              </div>
            </div>

            {/* History trend */}
            <div style={{ marginBottom: 28 }}>
              <HistoryTable history={history} />
            </div>

            {/* Suite details */}
            <div>
              <h2 style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 14, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Suite Details
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {latest.suites.map((suite, i) => (
                  <SuiteCard key={i} suite={suite} />
                ))}
              </div>
            </div>

            {/* Run commands */}
            <div style={{
              marginTop: 32,
              padding: '18px 20px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 12,
            }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 12 }}>🚀 Run Evals</div>
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, fontSize: 12,
              }}>
                {[
                  { cmd: 'npm run eval', cost: '$0', label: 'Heuristic only', desc: 'Layer 1 heuristic tests. No API calls. Run on every commit.' },
                  { cmd: 'npm run eval:pr', cost: '~$0.01', label: 'PR merge suite', desc: 'Layers 1-3: importance, semantic, retrieval. Haiku + Gemini only.' },
                  { cmd: 'npm run eval:full', cost: '~$0.10', label: 'Full suite', desc: 'All 4 layers including E2E Sonnet calls and LLM judge.' },
                ].map(({ cmd, cost, label, desc }) => (
                  <div key={cmd} style={{
                    padding: '12px 14px',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontWeight: 600, color: 'var(--accent-blue)' }}>{label}</span>
                      <span style={{ color: 'var(--accent-green)', fontWeight: 600 }}>{cost}</span>
                    </div>
                    <code style={{ display: 'block', color: 'var(--accent-green)', marginBottom: 6, fontFamily: 'JetBrains Mono, monospace', fontSize: 11 }}>
                      {cmd}
                    </code>
                    <span style={{ color: 'var(--text-muted)' }}>{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
