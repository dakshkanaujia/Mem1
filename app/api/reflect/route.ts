/**
 * POST /api/reflect
 * Manual reflection trigger (for demo reset / force refresh).
 * Body: { "force": true }
 */

import { NextRequest, NextResponse } from 'next/server';
import { forceReflection } from '@/lib/reflectionService';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const force = body?.force === true;

    if (!force) {
      return NextResponse.json({ error: 'Pass { "force": true } to trigger manually', code: 'INVALID_INPUT' }, { status: 400 });
    }

    const reflections = await forceReflection();
    return NextResponse.json({ reflections, count: reflections.length });
  } catch (err) {
    console.error('[/api/reflect]', err);
    return NextResponse.json({ error: String(err), code: 'LLM_ERROR' }, { status: 500 });
  }
}
