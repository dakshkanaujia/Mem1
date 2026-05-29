'use client';

import { useState, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import ChatPanel from '@/components/chat/ChatPanel';
import DashboardPanel from '@/components/dashboard/DashboardPanel';

export type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  memories_used?: MemoryUsed[];
  timestamp: Date;
};

export type MemoryUsed = {
  id: string;
  type: 'episodic' | 'semantic' | 'reflection';
  content: string;
  importance: number;
};

// Minimal geometric AI icon — no emojis
function LogoMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="20" height="20" rx="4" stroke="var(--text-secondary)" strokeWidth="1.2"/>
      <circle cx="11" cy="11" r="3" fill="var(--text-primary)" opacity="0.9"/>
      <line x1="11" y1="4" x2="11" y2="8" stroke="var(--text-secondary)" strokeWidth="1.2" strokeLinecap="round"/>
      <line x1="11" y1="14" x2="11" y2="18" stroke="var(--text-secondary)" strokeWidth="1.2" strokeLinecap="round"/>
      <line x1="4" y1="11" x2="8" y2="11" stroke="var(--text-secondary)" strokeWidth="1.2" strokeLinecap="round"/>
      <line x1="14" y1="11" x2="18" y2="11" stroke="var(--text-secondary)" strokeWidth="1.2" strokeLinecap="round"/>
    </svg>
  );
}

export default function HomePage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId] = useState<string>(() => {
    if (typeof window === 'undefined') return uuidv4();
    const stored = localStorage.getItem('mem1-session');
    if (stored) return stored;
    const newId = uuidv4();
    localStorage.setItem('mem1-session', newId);
    return newId;
  });
  const [memoriesVersion, setMemoriesVersion] = useState(0);

  const sendMessage = useCallback(async (content: string) => {
    if (!content.trim() || isLoading) return;

    const userMsg: Message = {
      id: uuidv4(),
      role: 'user',
      content,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, session_id: sessionId }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat failed');

      const assistantMsg: Message = {
        id: uuidv4(),
        role: 'assistant',
        content: data.reply,
        memories_used: data.memories_used,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, assistantMsg]);
      setMemoriesVersion(v => v + 1);
    } catch (err) {
      const errorMsg: Message = {
        id: uuidv4(),
        role: 'assistant',
        content: `Error: ${err instanceof Error ? err.message : 'Something went wrong'}`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, sessionId]);

  const handleReset = async () => {
    if (!confirm('Reset all demo data? This cannot be undone.')) return;
    await fetch('/api/demo/reset', { method: 'POST' });
    setMessages([]);
    setMemoriesVersion(v => v + 1);
    localStorage.removeItem('mem1-session');
    window.location.reload();
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      overflow: 'hidden',
      background: 'var(--bg-base)',
    }}>
      {/* Header */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 20px',
        height: '48px',
        borderBottom: '1px solid var(--border)',
        background: 'var(--bg-base)',
        flexShrink: 0,
        zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <LogoMark />
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{
              fontWeight: 600,
              fontSize: 15,
              letterSpacing: '-0.02em',
              color: 'var(--text-primary)',
            }}>
              Mem1
            </span>
            <span style={{
              fontSize: 11,
              color: 'var(--text-muted)',
              fontWeight: 400,
              letterSpacing: '0.02em',
            }}>
              Cognitive Memory Layer
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11,
            color: 'var(--text-muted)',
          }}>
            <div style={{
              width: 5, height: 5, borderRadius: '50%',
              background: '#4A7BF7',
              animation: 'pulse-subtle 3s ease infinite',
            }} />
            Claude + Gemini
          </div>
          <button
            className="btn btn-subtle-danger"
            style={{ padding: '5px 12px' }}
            onClick={handleReset}
          >
            Reset
          </button>
        </div>
      </header>

      {/* Main split pane */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Chat — 40% */}
        <div style={{
          width: '40%',
          minWidth: 340,
          maxWidth: 520,
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-base)',
        }}>
          <ChatPanel messages={messages} isLoading={isLoading} onSend={sendMessage} />
        </div>
        {/* Dashboard — 60% */}
        <div style={{ flex: 1, overflow: 'hidden', background: 'var(--bg-surface)' }}>
          <DashboardPanel memoriesVersion={memoriesVersion} />
        </div>
      </div>
    </div>
  );
}
