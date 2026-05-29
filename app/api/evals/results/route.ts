/**
 * GET /api/evals/results
 * Returns all saved benchmark reports from evals/results/*.json
 * Used by the /evals dashboard page.
 */

import { NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const dir = path.join(process.cwd(), 'evals', 'results');

    if (!fs.existsSync(dir)) {
      return NextResponse.json({ results: [], latest: null });
    }

    const files = fs.readdirSync(dir)
      .filter(f => f.endsWith('.json'))
      .sort()
      .reverse()
      .slice(0, 20); // last 20 runs

    const results = files.map(f => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8'));
      } catch {
        return null;
      }
    }).filter(Boolean);

    return NextResponse.json({
      results,
      latest: results[0] ?? null,
      count: results.length,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
