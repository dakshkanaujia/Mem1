/**
 * POST /api/chat
 * Full memory pipeline:
 * 1. Embed user message (Gemini)
 * 2. Store episodic memory (heuristic/Haiku score)
 * 3. Classify semantic signal (Haiku)
 * 4. Check reflection trigger
 * 5. Retrieve top-5 memories (hybrid)
 * 6. Call Claude Sonnet with memory context
 * 7. Store assistant message + return reply
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabaseServer';
import {
  storeMemory,
  retrieveMemories,
  classifySemantic,
  getLatestReflection,
  DEMO_USER_ID,
  type Memory,
} from '@/lib/memoryService';
import { checkAndTriggerReflection } from '@/lib/reflectionService';
import { chat } from '@/lib/agentService';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, session_id } = body as { message: string; session_id: string };

    if (!message?.trim()) {
      return NextResponse.json({ error: 'Message is required', code: 'INVALID_INPUT' }, { status: 400 });
    }

    const sessionId = session_id || 'default-session';

    // ── 1. Store episodic memory (embed + score inside storeMemory) ──
    const episodicMemory = await storeMemory({
      type: 'episodic',
      content: message,
      session_id: sessionId,
      embed: true,
    });

    // ── 2. Semantic classification (Haiku) ───────────────────────────
    // Fetch recent messages for context (last 3, no DB roundtrip for perf)
    let semanticMemory: Memory | null = null;
    const semanticResult = await classifySemantic(message, []);
    if (semanticResult?.is_semantic) {
      semanticMemory = await storeMemory({
        type: 'semantic',
        content: message,
        session_id: sessionId,
        label: semanticResult.label,
        importance: Math.max(episodicMemory.importance, 0.6),
        embed: false, // semantic memories don't need separate embedding
      });
    }

    // ── 3. Check reflection trigger (every 5 memories, 10-min debounce) ──
    checkAndTriggerReflection().catch(() => {}); // non-blocking

    // ── 4. Hybrid retrieval ──────────────────────────────────────────
    const allRetrieved = await retrieveMemories({ query: message, limit: 6 });

    const episodic = allRetrieved.filter(m => m.type === 'episodic');
    const semantic = allRetrieved.filter(m => m.type === 'semantic');

    // Always append latest reflection
    const latestReflection = await getLatestReflection();

    // ── 5. Agent response (Claude Sonnet) ────────────────────────────
    const reply = await chat({
      message,
      context: { episodic, semantic, reflection: latestReflection },
    });

    // ── 6. Store assistant message ───────────────────────────────────
    const supabase = getSupabaseServer();
    const memoryIds = [
      episodicMemory.id,
      semanticMemory?.id,
      latestReflection?.id,
      ...allRetrieved.map(m => m.id),
    ].filter(Boolean) as string[];

    await supabase.from('messages').insert([
      { user_id: DEMO_USER_ID, session_id: sessionId, role: 'user', content: message },
      {
        user_id: DEMO_USER_ID,
        session_id: sessionId,
        role: 'assistant',
        content: reply,
        memory_ids: memoryIds,
      },
    ]);

    return NextResponse.json({
      reply,
      memories_used: [
        ...allRetrieved.map(m => ({
          id: m.id,
          type: m.type,
          content: m.content.slice(0, 120),
          importance: m.importance,
        })),
        ...(latestReflection
          ? [{ id: latestReflection.id, type: latestReflection.type, content: latestReflection.content.slice(0, 120), importance: latestReflection.importance }]
          : []),
      ],
    });
  } catch (err) {
    console.error('[/api/chat]', err);
    return NextResponse.json(
      { error: String(err), code: 'LLM_ERROR' },
      { status: 500 }
    );
  }
}
