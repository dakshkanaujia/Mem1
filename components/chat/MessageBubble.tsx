'use client';

import { useState } from 'react';
import { type Message, type MemoryUsed } from '@/app/page';

interface MessageBubbleProps {
  message: Message;
}

const TYPE_LABELS: Record<string, string> = {
  episodic:   'episodic',
  semantic:   'semantic',
  reflection: 'reflection',
};

// Small AI node icon
function AIIcon() {
  return (
    <div style={{
      width: 26, height: 26,
      borderRadius: 'var(--radius-sm)',
      border: '1px solid var(--border)',
      background: 'var(--bg-elevated)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexShrink: 0,
    }}>
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
        <circle cx="6" cy="6" r="2.5" fill="var(--text-secondary)"/>
        <circle cx="6" cy="6" r="5" stroke="var(--border-active)" strokeWidth="0.8"/>
      </svg>
    </div>
  );
}

// User initial icon
function UserIcon() {
  return (
    <div style={{
      width: 26, height: 26,
      borderRadius: 'var(--radius-sm)',
      border: '1px solid var(--border)',
      background: 'var(--bg-overlay)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexShrink: 0,
      fontSize: 10,
      fontWeight: 600,
      color: 'var(--text-muted)',
      letterSpacing: '0.04em',
    }}>
      U
    </div>
  );
}

function MemoryTrace({ memories }: { memories: MemoryUsed[] }) {
  const [open, setOpen] = useState(false);
  if (!memories || memories.length === 0) return null;

  return (
    <div style={{ marginTop: 6 }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 5,
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--text-muted)', fontSize: 11,
          padding: 0, fontFamily: 'inherit',
          transition: 'color 0.15s',
        }}
        onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
        onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
      >
        <svg
          width="10" height="10" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2.5"
          style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}
        >
          <polyline points="9 18 15 12 9 6"/>
        </svg>
        {memories.length} {memories.length === 1 ? 'memory' : 'memories'} used
      </button>

      {open && (
        <div style={{
          marginTop: 6,
          padding: '10px 12px',
          background: 'var(--bg-base)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          display: 'flex', flexDirection: 'column', gap: 8,
          animation: 'fadeSlideIn 0.2s ease',
        }}>
          {memories.map(m => (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="tag">{TYPE_LABELS[m.type] ?? m.type}</span>
                <span className="mono" style={{ marginLeft: 'auto' }}>
                  {m.importance.toFixed(2)}
                </span>
              </div>
              <div style={{
                fontSize: 12, color: 'var(--text-secondary)',
                lineHeight: 1.5, fontStyle: 'italic',
              }}>
                "{m.content}"
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user';

  return (
    <div
      className="fade-in"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isUser ? 'flex-end' : 'flex-start',
        gap: 3,
        padding: '4px 0',
      }}
    >
      <div style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
        flexDirection: isUser ? 'row-reverse' : 'row',
        maxWidth: '86%',
      }}>
        {isUser ? <UserIcon /> : <AIIcon />}

        {/* Bubble */}
        <div style={{
          padding: '9px 13px',
          background: isUser ? 'var(--bg-overlay)' : 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          borderRadius: isUser
            ? 'var(--radius-lg) 3px var(--radius-lg) var(--radius-lg)'
            : '3px var(--radius-lg) var(--radius-lg) var(--radius-lg)',
          color: 'var(--text-primary)',
          fontSize: 14,
          lineHeight: 1.65,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}>
          {message.content}
        </div>
      </div>

      {/* Memory trace (assistant only) */}
      {!isUser && message.memories_used && (
        <div style={{ paddingLeft: 34, maxWidth: '86%' }}>
          <MemoryTrace memories={message.memories_used} />
        </div>
      )}

      {/* Timestamp */}
      <div style={{
        fontSize: 10,
        color: 'var(--text-muted)',
        paddingLeft: isUser ? 0 : 34,
        paddingRight: isUser ? 34 : 0,
        fontFamily: "'JetBrains Mono', monospace",
      }}>
        {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>
    </div>
  );
}
