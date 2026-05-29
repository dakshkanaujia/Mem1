'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

type GraphNode = { id: string; label: string; importance: number };
type GraphEdge = { source: string; target: string; weight: number };
type GraphData = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  computed_at: string | null;
};

// Neutral monochrome node color — no neon, no bright colors
function getNodeFill(importance: number): string {
  if (importance >= 0.7) return 'rgba(192, 196, 208, 0.9)';   // near-white
  if (importance >= 0.4) return 'rgba(107, 112, 128, 0.85)';  // mid gray
  return 'rgba(45, 50, 64, 0.9)';                             // dark muted
}

function getNodeStroke(importance: number): string {
  if (importance >= 0.7) return 'rgba(255,255,255,0.25)';
  if (importance >= 0.4) return 'rgba(255,255,255,0.12)';
  return 'rgba(255,255,255,0.06)';
}

type NodePosition = Record<string, { x: number; y: number }>;

function computeLayout(nodes: GraphNode[], w: number, h: number): NodePosition {
  if (nodes.length === 0) return {};
  const cx = w / 2, cy = h / 2;
  const radius = Math.min(w, h) * 0.33;
  const positions: NodePosition = {};
  nodes.forEach((node, i) => {
    const angle = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
    const r = radius * (0.6 + node.importance * 0.4);
    positions[node.id] = {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  });
  return positions;
}

export default function MemoryGraph({ graphData }: { graphData: GraphData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 600, height: 400 });
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const positionsRef = useRef<NodePosition>({});

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setDimensions({ width: rect.width, height: rect.height });
      }
    };
    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width: w, height: h } = dimensions;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    if (!graphData.nodes?.length) return;

    const positions = computeLayout(graphData.nodes, w, h);
    positionsRef.current = positions;

    // Draw edges
    graphData.edges?.forEach(edge => {
      const src = positions[edge.source];
      const tgt = positions[edge.target];
      if (!src || !tgt) return;

      const opacity = 0.05 + edge.weight * 0.15;
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.strokeStyle = `rgba(255, 255, 255, ${opacity})`;
      ctx.lineWidth = 0.8 + edge.weight * 0.6;
      ctx.stroke();
    });

    // Draw nodes
    graphData.nodes.forEach(node => {
      const pos = positions[node.id];
      if (!pos) return;

      const nodeRadius = 6 + node.importance * 12;
      const isHovered = hoveredNode === node.id;

      // Hover highlight ring
      if (isHovered) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, nodeRadius + 5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, nodeRadius + 5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.10)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Node fill
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nodeRadius, 0, Math.PI * 2);
      ctx.fillStyle = getNodeFill(node.importance);
      ctx.fill();

      // Node stroke
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nodeRadius, 0, Math.PI * 2);
      ctx.strokeStyle = getNodeStroke(node.importance);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Label
      const fontSize = Math.max(10, 9 + node.importance * 3);
      ctx.font = `${fontSize}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isHovered
        ? 'rgba(240, 242, 248, 0.9)'
        : `rgba(107, 112, 128, ${0.5 + node.importance * 0.5})`;

      const maxChars = Math.floor(10 + node.importance * 10);
      const label = node.label.length > maxChars
        ? node.label.slice(0, maxChars) + '...'
        : node.label;
      ctx.fillText(label, pos.x, pos.y + nodeRadius + 7);
    });
  }, [graphData, dimensions, hoveredNode]);

  useEffect(() => { draw(); }, [draw]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const positions = positionsRef.current;

    let found: string | null = null;
    for (const node of graphData.nodes) {
      const pos = positions[node.id];
      if (!pos) continue;
      const nodeRadius = 6 + node.importance * 12;
      const dx = mx - pos.x, dy = my - pos.y;
      if (Math.sqrt(dx * dx + dy * dy) <= nodeRadius + 4) {
        found = node.id;
        break;
      }
    }
    setHoveredNode(found);
    canvas.style.cursor = found ? 'pointer' : 'default';
  }, [graphData.nodes]);

  if (!graphData.nodes?.length) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', height: '100%', gap: 14, color: 'var(--text-muted)',
        textAlign: 'center', padding: 32,
      }}>
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="4" stroke="var(--border-active)" strokeWidth="1.2"/>
          <circle cx="8"  cy="12" r="3" stroke="var(--border-active)" strokeWidth="1" opacity="0.6"/>
          <circle cx="32" cy="12" r="3" stroke="var(--border-active)" strokeWidth="1" opacity="0.6"/>
          <circle cx="10" cy="30" r="3" stroke="var(--border-active)" strokeWidth="1" opacity="0.4"/>
          <circle cx="30" cy="30" r="3" stroke="var(--border-active)" strokeWidth="1" opacity="0.4"/>
          <line x1="16" y1="18" x2="11" y2="14" stroke="var(--border-active)" strokeWidth="0.8" opacity="0.5"/>
          <line x1="24" y1="18" x2="29" y2="14" stroke="var(--border-active)" strokeWidth="0.8" opacity="0.5"/>
          <line x1="17" y1="23" x2="12" y2="28" stroke="var(--border-active)" strokeWidth="0.8" opacity="0.3"/>
          <line x1="23" y1="23" x2="28" y2="28" stroke="var(--border-active)" strokeWidth="0.8" opacity="0.3"/>
        </svg>
        <div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
            Memory graph not yet computed
          </div>
          <div style={{ fontSize: 12, maxWidth: 280, lineHeight: 1.6, opacity: 0.7 }}>
            The graph is generated after each reflection cycle.
            Use Trigger Reflection in the Reflections tab.
          </div>
        </div>
        {graphData.computed_at && (
          <span className="mono" style={{ fontSize: 10 }}>
            Last computed {new Date(graphData.computed_at).toLocaleString()}
          </span>
        )}
      </div>
    );
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Graph header */}
      <div style={{
        padding: '10px 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        borderBottom: '1px solid var(--border)',
        flexShrink: 0,
      }}>
        <span className="label-xs">
          {graphData.nodes.length} nodes · {graphData.edges?.length ?? 0} connections
        </span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          {[
            { label: 'High', fill: 'rgba(192,196,208,0.9)' },
            { label: 'Mid',  fill: 'rgba(107,112,128,0.85)' },
            { label: 'Low',  fill: 'rgba(45,50,64,0.9)' },
          ].map(({ label, fill }) => (
            <span key={label} style={{
              display: 'flex', alignItems: 'center', gap: 5,
              fontSize: 10, color: 'var(--text-muted)',
            }}>
              <span style={{
                width: 8, height: 8, borderRadius: '50%',
                background: fill, display: 'inline-block',
                border: '1px solid rgba(255,255,255,0.08)',
              }} />
              {label}
            </span>
          ))}
          {graphData.computed_at && (
            <span className="mono" style={{ fontSize: 10 }}>
              {new Date(graphData.computed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>

      {/* Canvas */}
      <div ref={containerRef} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block' }}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredNode(null)}
        />
      </div>
    </div>
  );
}
