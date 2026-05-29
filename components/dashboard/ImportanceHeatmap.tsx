'use client';

type Memory = {
  id: string;
  type: 'episodic' | 'semantic' | 'reflection';
  content: string;
  label: string | null;
  importance: number;
  created_at: string;
};

export default function ImportanceHeatmap({ memories }: { memories: Memory[] }) {
  const sorted = [...memories].sort((a, b) => b.importance - a.importance);

  if (sorted.length === 0) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', height: '100%', gap: 10, color: 'var(--text-muted)',
        textAlign: 'center', padding: 24,
      }}>
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <rect x="1" y="1" width="26" height="26" rx="5" stroke="var(--border-active)" strokeWidth="1"/>
          <rect x="5" y="17" width="4" height="6" rx="1" fill="var(--text-muted)" opacity="0.3"/>
          <rect x="12" y="11" width="4" height="12" rx="1" fill="var(--text-muted)" opacity="0.5"/>
          <rect x="19" y="6" width="4" height="17" rx="1" fill="var(--text-muted)" opacity="0.8"/>
        </svg>
        <div style={{ fontSize: 13 }}>No memories to rank yet</div>
        <div style={{ fontSize: 11, maxWidth: 220, opacity: 0.7, lineHeight: 1.6 }}>
          Memory importance is scored during extraction
        </div>
      </div>
    );
  }

  const maxImportance = sorted[0]?.importance ?? 1;

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '16px 24px' }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 14,
      }}>
        <span className="label-xs">{sorted.length} memories ranked by importance</span>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {[
            { label: 'High', opacity: 1 },
            { label: 'Mid', opacity: 0.55 },
            { label: 'Low', opacity: 0.28 },
          ].map(({ label, opacity }) => (
            <span key={label} style={{
              display: 'flex', alignItems: 'center', gap: 5,
              fontSize: 10, color: 'var(--text-muted)',
            }}>
              <span style={{
                width: 20, height: 2, borderRadius: 1,
                background: 'var(--text-secondary)',
                opacity, display: 'inline-block',
              }} />
              {label}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {sorted.map((memory, i) => {
          const scale = memory.importance / maxImportance;
          const textOpacity = 0.35 + scale * 0.65;

          return (
            <div
              key={memory.id}
              className="fade-in"
              style={{
                padding: '11px 14px',
                background: `rgba(255,255,255,${0.008 + scale * 0.022})`,
                borderRadius: 'var(--radius)',
                animationDelay: `${i * 20}ms`,
                transition: 'background 0.15s ease',
                cursor: 'default',
                border: '1px solid transparent',
              }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLElement).style.background =
                  `rgba(255,255,255,${0.018 + scale * 0.032})`;
                (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)';
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLElement).style.background =
                  `rgba(255,255,255,${0.008 + scale * 0.022})`;
                (e.currentTarget as HTMLElement).style.borderColor = 'transparent';
              }}
            >
              {/* Intensity bar + score */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 7 }}>
                <div className="conf-track" style={{ flex: 1 }}>
                  <div
                    className="conf-fill"
                    style={{
                      width: `${memory.importance * 100}%`,
                      opacity: textOpacity,
                    }}
                  />
                </div>
                <span className="mono" style={{
                  fontSize: 10,
                  minWidth: 30, textAlign: 'right',
                  opacity: textOpacity,
                }}>
                  {memory.importance.toFixed(2)}
                </span>
              </div>

              {/* Content text */}
              <div style={{
                fontSize: 13,
                color: 'var(--text-primary)',
                lineHeight: 1.5,
                opacity: textOpacity,
                fontWeight: scale > 0.7 ? 500 : 400,
              }}>
                {memory.content.slice(0, 200)}
              </div>

              {/* Footer metadata */}
              <div style={{ marginTop: 7, display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="tag" style={{ opacity: textOpacity }}>
                  {memory.type}
                </span>
                <span className="mono" style={{ fontSize: 10, opacity: textOpacity * 0.7 }}>
                  {new Date(memory.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
