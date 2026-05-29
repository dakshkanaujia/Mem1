'use client';

import { useState, useEffect, useCallback } from 'react';
import TimelineView from './TimelineView';
import ImportanceHeatmap from './ImportanceHeatmap';
import ReflectionPanel from './ReflectionPanel';
import MemoryGraph from './MemoryGraph';

type Memory = {
  id: string;
  type: 'episodic' | 'semantic' | 'reflection';
  content: string;
  label: string | null;
  importance: number;
  created_at: string;
};

type GraphData = {
  nodes: Array<{ id: string; label: string; importance: number }>;
  edges: Array<{ source: string; target: string; weight: number }>;
  computed_at: string | null;
};

const TABS = [
  { id: 'reflections', label: 'Reflections' },
  { id: 'timeline',   label: 'Timeline'    },
  { id: 'heatmap',    label: 'Heatmap'     },
  { id: 'graph',      label: 'Graph'       },
];

interface DashboardPanelProps {
  memoriesVersion: number;
}

export default function DashboardPanel({ memoriesVersion }: DashboardPanelProps) {
  const [activeTab, setActiveTab] = useState('reflections');
  const [memories, setMemories] = useState<Memory[]>([]);
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], edges: [], computed_at: null });
  const [isLoading, setIsLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchMemories = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/memories?limit=100');
      const data = await res.json();
      setMemories(data.memories ?? []);
      setLastUpdated(new Date());
    } catch {
      // silent fail
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchGraph = useCallback(async () => {
    try {
      const res = await fetch('/api/memories/graph');
      const data = await res.json();
      setGraphData(data);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    if (memoriesVersion > 0) {
      fetchMemories();
      fetchGraph();
    }
  }, [memoriesVersion, fetchMemories, fetchGraph]);

  useEffect(() => {
    fetchMemories();
    fetchGraph();
  }, [fetchMemories, fetchGraph]);

  const episodic    = memories.filter(m => m.type === 'episodic');
  const semantic    = memories.filter(m => m.type === 'semantic');
  const reflections = memories.filter(m => m.type === 'reflection');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>

      {/* Dashboard header */}
      <div style={{
        padding: '0 20px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: '48px',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span className="label-xs">Memory System</span>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <StatCount label="Episodic" count={episodic.length} />
            <StatCount label="Semantic" count={semantic.length} />
            <StatCount label="Insights" count={reflections.length} />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isLoading && <div className="spinner" />}
          {lastUpdated && (
            <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: "'JetBrains Mono', monospace" }}>
              {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
          <button
            className="btn btn-ghost"
            style={{ fontSize: 11, padding: '4px 10px' }}
            onClick={() => { fetchMemories(); fetchGraph(); }}
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Tab bar */}
      <div className="tab-bar" style={{ padding: '0 20px', flexShrink: 0 }}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            className={`tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        {activeTab === 'reflections' && <ReflectionPanel memories={reflections} />}
        {activeTab === 'timeline'    && <TimelineView memories={memories} />}
        {activeTab === 'heatmap'     && <ImportanceHeatmap memories={memories} />}
        {activeTab === 'graph'       && <MemoryGraph graphData={graphData} />}
      </div>
    </div>
  );
}

function StatCount({ label, count }: { label: string; count: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>{count}</span>
      <span style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.02em' }}>{label}</span>
    </div>
  );
}
