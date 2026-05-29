/**
 * POST /api/demo/reset
 * Wipes all memories and messages for the demo user.
 * Use before a fresh demo run.
 */

import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabaseServer';
import { DEMO_USER_ID } from '@/lib/memoryService';

export async function POST() {
  try {
    const supabase = getSupabaseServer();

    await supabase.from('memories').delete().eq('user_id', DEMO_USER_ID);
    await supabase.from('messages').delete().eq('user_id', DEMO_USER_ID);
    await supabase.from('memory_graph').delete().eq('user_id', DEMO_USER_ID);

    return NextResponse.json({ success: true, message: 'Demo data reset successfully' });
  } catch (err) {
    console.error('[/api/demo/reset]', err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
