'use client';

import { useRef, useEffect } from 'react';
import { type Message } from '@/app/page';
import MessageBubble from './MessageBubble';
import ChatInput from './ChatInput';

interface ChatPanelProps {
  messages: Message[];
  isLoading: boolean;
  onSend: (content: string) => void;
}

// Minimal abstract AI glyph for empty state
function AIGlyph() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="38" height="38" rx="8" stroke="var(--border-active)" strokeWidth="1"/>
      <circle cx="20" cy="20" r="5" stroke="var(--text-muted)" strokeWidth="1.2"/>
      <line x1="20" y1="7" x2="20" y2="14" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round"/>
      <line x1="20" y1="26" x2="20" y2="33" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round"/>
      <line x1="7" y1="20" x2="14" y2="20" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round"/>
      <line x1="26" y1="20" x2="33" y2="20" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round"/>
      <line x1="11.5" y1="11.5" x2="16" y2="16" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round" opacity="0.5"/>
      <line x1="24" y1="24" x2="28.5" y2="28.5" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round" opacity="0.5"/>
      <line x1="28.5" y1="11.5" x2="24" y2="16" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round" opacity="0.5"/>
      <line x1="16" y1="24" x2="11.5" y2="28.5" stroke="var(--border-active)" strokeWidth="1" strokeLinecap="round" opacity="0.5"/>
    </svg>
  );
}

const SUGGESTED_PROMPTS = [
  "I'm preparing for ML internships",
  "I prefer concise, implementation-focused explanations",
  "Help me build a recommendation system",
];

export default function ChatPanel({ messages, isLoading, onSend }: ChatPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Messages area */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '0',
        display: 'flex',
        flexDirection: 'column',
      }}>
        {messages.length === 0 ? (
          /* Empty state */
          <div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 24,
            padding: '48px 32px',
            textAlign: 'center',
          }}>
            <AIGlyph />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{
                fontWeight: 600,
                fontSize: 16,
                color: 'var(--text-primary)',
                letterSpacing: '-0.01em',
              }}>
                Start a conversation
              </div>
              <div style={{
                fontSize: 13,
                color: 'var(--text-muted)',
                lineHeight: 1.6,
                maxWidth: 260,
              }}>
                Your memory layer will learn and adapt as you interact.
              </div>
            </div>

            {/* Suggested prompts */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              width: '100%',
              maxWidth: 320,
            }}>
              {SUGGESTED_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  onClick={() => onSend(prompt)}
                  style={{
                    background: 'transparent',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    color: 'var(--text-secondary)',
                    fontSize: 12,
                    padding: '9px 14px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    lineHeight: 1.5,
                    transition: 'border-color 0.15s ease, color 0.15s ease',
                  }}
                  onMouseEnter={e => {
                    (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-active)';
                    (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)';
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)';
                    (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)';
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            padding: '20px 20px 8px',
          }}>
            {messages.map(msg => (
              <MessageBubble key={msg.id} message={msg} />
            ))}

            {isLoading && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 0',
              }}>
                {/* AI indicator */}
                <div style={{
                  width: 26, height: 26,
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-elevated)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <circle cx="6" cy="6" r="2.5" fill="var(--text-muted)"/>
                    <circle cx="6" cy="6" r="5" stroke="var(--border-active)" strokeWidth="0.8"/>
                  </svg>
                </div>
                <div style={{
                  padding: '8px 12px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px 8px 8px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                }}>
                  <div className="typing-dot" />
                  <div className="typing-dot" />
                  <div className="typing-dot" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <ChatInput onSend={onSend} disabled={isLoading} />
    </div>
  );
}
