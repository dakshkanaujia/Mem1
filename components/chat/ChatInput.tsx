'use client';

import { useState, useRef, useEffect } from 'react';

interface ChatInputProps {
  onSend: (content: string) => void;
  disabled: boolean;
}

export default function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
  }, [value]);

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const canSend = value.trim() && !disabled;

  return (
    <div style={{
      padding: '12px 16px 14px',
      borderTop: '1px solid var(--border)',
      background: 'var(--bg-base)',
      flexShrink: 0,
    }}>
      <div
        ref={containerRef}
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'flex-end',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: '9px 9px 9px 14px',
          transition: 'border-color 0.15s ease',
        }}
        onFocusCapture={e => {
          if (containerRef.current) containerRef.current.style.borderColor = 'var(--border-active)';
        }}
        onBlurCapture={e => {
          if (containerRef.current) containerRef.current.style.borderColor = 'var(--border)';
        }}
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder="Message Mem1..."
          rows={1}
          style={{
            flex: 1,
            background: 'none',
            border: 'none',
            outline: 'none',
            resize: 'none',
            color: 'var(--text-primary)',
            fontSize: 14,
            fontFamily: 'inherit',
            lineHeight: 1.6,
            padding: 0,
            maxHeight: 120,
            overflowY: 'auto',
          }}
        />
        <button
          id="chat-send-btn"
          onClick={submit}
          disabled={!canSend}
          style={{
            width: 32, height: 32,
            borderRadius: 'var(--radius)',
            background: canSend ? 'var(--accent)' : 'var(--bg-overlay)',
            border: 'none',
            cursor: canSend ? 'pointer' : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.15s ease, opacity 0.15s ease',
            flexShrink: 0,
            opacity: canSend ? 1 : 0.4,
          }}
        >
          {disabled ? (
            <div className="spinner" style={{ width: 12, height: 12 }} />
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <line x1="22" y1="2" x2="11" y2="13"/>
              <polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          )}
        </button>
      </div>
      <div style={{
        marginTop: 7,
        fontSize: 10,
        color: 'var(--text-muted)',
        textAlign: 'center',
        letterSpacing: '0.02em',
      }}>
        Enter to send · Shift+Enter for newline
      </div>
    </div>
  );
}
