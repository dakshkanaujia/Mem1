'use client';

import { useState } from 'react';

type Memory = {
  id: string;
  type: 'episodic' | 'semantic' | 'reflection';
  content: string;
  label: string | null;
  importance: number;
  created_at: string;
};

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString([], {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// Minimal empty state placeholder
function EmptyState() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      gap: 16, textAlign: 'center', padding: '52px 32px',
      border: '1px dashed var(--border)',
      borderRadius: 'var(--radius-lg)',
    }}>
      <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
        <rect x="1" y="1" width="30" height="30" rx="6" stroke="var(--border-active)" strokeWidth="1"/>
        <line x1="8" y1="11" x2="24" y2="11" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round"/>
        <line x1="8" y1="16" x2="20" y2="16" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round"/>
        <line x1="8" y1="21" x2="16" y2="21" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round"/>
      </svg>
      <div>
        <div style={{ fontWeight: 500, fontSize: 14, color: 'var(--text-secondary)', marginBottom: 6 }}>
          No insights yet
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 280, lineHeight: 1.6 }}>
          Reflections are synthesized automatically after every 5 memories, or trigger them manually below.
        </div>
      </div>
    </div>
  );
}

export default function ReflectionPanel({ memories }: { memories: Memory[] }) {
  const [forceLoading, setForceLoading] = useState(false);
  const [forceResult, setForceResult] = useState<string | null>(null);

  const sorted = [...memories].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const handleForceReflect = async () => {
    setForceLoading(true);
    setForceResult(null);
    try {
      const res = await fetch('/api/reflect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true }),
      });
      const data = await res.json();
      setForceResult(`${data.count ?? 0} new ${data.count !== 1 ? 'insights' : 'insight'} generated`);
    } catch {
      setForceResult('Reflection failed');
    } finally {
      setForceLoading(false);
    }
  };

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '20px 24px' }}>

      {/* Header card */}
      <div style={{
        padding: '16px 20px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        marginBottom: 20,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 16,
      }}>
        <div>
          <div style={{
            fontWeight: 600, fontSize: 14,
            color: 'var(--text-primary)',
            marginBottom: 4,
            letterSpacing: '-0.01em',
          }}>
            Behavioral Insights
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6, maxWidth: 380 }}>
            Synthesized patterns from your conversation history. These insights
            inform how the agent reasons and responds.
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
          <button
            className="btn btn-ghost"
            style={{ fontSize: 11, padding: '5px 12px', whiteSpace: 'nowrap' }}
            onClick={handleForceReflect}
            disabled={forceLoading}
            id="force-reflect-btn"
          >
            {forceLoading ? (
              <>
                <div className="spinner" style={{ width: 10, height: 10 }} />
                Reflecting...
              </>
            ) : (
              'Trigger Reflection'
            )}
          </button>
          {forceResult && (
            <span style={{
              fontSize: 11,
              color: 'var(--text-secondary)',
              animation: 'fadeSlideIn 0.25s ease',
            }}>
              {forceResult}
            </span>
          )}
        </div>
      </div>

      {/* Empty or list */}
      {sorted.length === 0 ? (
        <EmptyState />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {sorted.map((memory, i) => (
            <InsightCard key={memory.id} memory={memory} isNewest={i === 0} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function InsightCard({ memory, isNewest, index }: { memory: Memory; isNewest: boolean; index: number }) {
  return (
    <div
      className={`insight-card fade-in`}
      style={{ animationDelay: `${index * 40}ms` }}
    >
      {/* Card header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="tag">Behavioral</span>
          {isNewest && (
            <span className="tag" style={{ color: 'var(--accent)', borderColor: 'var(--accent-subtle)' }}>
              Latest
            </span>
          )}
        </div>
        <span className="mono" style={{ fontSize: 10 }}>
          {new Date(memory.created_at).toLocaleString([], {
            month: 'short', day: 'numeric',
            hour: '2-digit', minute: '2-digit',
          })}
        </span>
      </div>

      {/* Divider */}
      <div className="divider" style={{ marginBottom: 10 }} />

      {/* Insight text */}
      <div style={{
        fontSize: 13,
        color: 'var(--text-primary)',
        lineHeight: 1.65,
        marginBottom: 12,
      }}>
        {memory.content}
      </div>

      {/* Confidence indicator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div className="conf-track">
          <div
            className="conf-fill"
            style={{
              width: `${memory.importance * 100}%`,
              opacity: 0.4 + memory.importance * 0.6,
            }}
          />
        </div>
        <span className="mono" style={{ fontSize: 10, minWidth: 28, textAlign: 'right' }}>
          {(memory.importance * 10).toFixed(1)}
        </span>
      </div>
    </div>
  );
}
