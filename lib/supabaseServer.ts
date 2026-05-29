/**
 * supabaseServer.ts
 * Server-side Supabase client using service role key.
 * Uses 'ws' package for WebSocket in Node.js < 22.
 */

import { createClient } from '@supabase/supabase-js';
import ws from 'ws';

export function getSupabaseServer() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      realtime: { transport: ws as unknown as typeof WebSocket },
    }
  );
}
