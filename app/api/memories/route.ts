/**
 * GET /api/memories
 * List memories with optional type filter.
 * Query params: type? (episodic|semantic|reflection), limit? (default 100)
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAllMemories, type MemoryType } from '@/lib/memoryService';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') as MemoryType | null;
    const limit = parseInt(searchParams.get('limit') ?? '100', 10);

    const memories = await getAllMemories({ type: type ?? undefined, limit });

    return NextResponse.json({ memories });
  } catch (err) {
    console.error('[/api/memories]', err);
    return NextResponse.json({ error: String(err), code: 'MEMORY_NOT_FOUND' }, { status: 500 });
  }
}
