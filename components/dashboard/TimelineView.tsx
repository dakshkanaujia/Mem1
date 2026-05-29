'use client';

type Memory = {
  id: string;
  type: 'episodic' | 'semantic' | 'reflection';
  content: string;
  label: string | null;
  importance: number;
  created_at: string;
};

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString([], {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// Small geometric dot for timeline nodes
function TimelineDot({ type }: { type: string }) {
  const opacity = type === 'reflection' ? 0.9 : type === 'semantic' ? 0.7 : 0.5;
  return (
    <div style={{
      position: 'absolute',
      left: 10,
      marginTop: 16,
      width: 8, height: 8,
      borderRadius: '50%',
      background: 'var(--text-secondary)',
      opacity,
      border: '1.5px solid var(--bg-surface)',
      flexShrink: 0,
    }} />
  );
}

export default function TimelineView({ memories }: { memories: Memory[] }) {
  if (memories.length === 0) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', height: '100%', gap: 10, color: 'var(--text-muted)',
        textAlign: 'center', padding: 24,
      }}>
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <circle cx="14" cy="14" r="13" stroke="var(--border-active)" strokeWidth="1"/>
          <line x1="14" y1="6" x2="14" y2="14" stroke="var(--border-active)" strokeWidth="1.2" strokeLinecap="round"/>
          <circle cx="14" cy="17" r="1.5" fill="var(--border-active)"/>
        </svg>
        <div style={{ fontSize: 13 }}>No memories yet</div>
        <div style={{ fontSize: 11, maxWidth: 220, opacity: 0.7, lineHeight: 1.6 }}>
          Send a message to start building your memory timeline
        </div>
      </div>
    );
  }

  const sorted = [...memories].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '16px 24px' }}>
      <div style={{ position: 'relative' }}>
        {/* Vertical line */}
        <div style={{
          position: 'absolute', left: 13, top: 16, bottom: 8,
          width: 1,
          background: 'var(--border)',
        }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 32 }}>
          {sorted.map((memory, i) => (
            <div
              key={memory.id}
              className="fade-in"
              style={{ animationDelay: `${i * 25}ms`, position: 'relative' }}
            >
              <TimelineDot type={memory.type} />

              {/* Memory row */}
              <div
                style={{
                  padding: '10px 14px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  transition: 'border-color 0.15s ease',
                  cursor: 'default',
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-active)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)';
                }}
              >
                {/* Row header */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 6,
                }}>
                  <span className="tag">{memory.type}</span>
                  {memory.label && (
                    <span className="label-sm" style={{ color: 'var(--text-muted)' }}>
                      {memory.label}
                    </span>
                  )}
                  <span className="mono" style={{ marginLeft: 'auto', fontSize: 10 }}>
                    {memory.importance.toFixed(2)}
                  </span>
                </div>

                {/* Content */}
                <div style={{
                  fontSize: 13,
                  color: 'var(--text-primary)',
                  lineHeight: 1.55,
                }}>
                  {memory.content}
                </div>

                {/* Timestamp */}
                <div className="mono" style={{ marginTop: 6, fontSize: 10 }}>
                  {formatTime(memory.created_at)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
