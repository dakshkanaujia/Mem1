/**
 * GET /api/memories/graph
 * Returns cached graph from memory_graph table.
 * NO live LLM call on this endpoint — pure cache read.
 */

import { NextResponse } from 'next/server';
import { getCachedGraph } from '@/lib/reflectionService';

export async function GET() {
  try {
    const graph = await getCachedGraph();

    if (!graph) {
      return NextResponse.json({
        nodes: [],
        edges: [],
        computed_at: null,
      });
    }

    return NextResponse.json({
      nodes: graph.nodes ?? [],
      edges: graph.edges ?? [],
      computed_at: graph.computed_at,
    });
  } catch (err) {
    console.error('[/api/memories/graph]', err);
    return NextResponse.json({ nodes: [], edges: [], computed_at: null });
  }
}
