/**
 * agentService.ts
 * ─────────────────────────────────────────────────────────
 * Assembles memory context and calls Claude Sonnet for chat.
 * Token budget: ≤800 tokens injected context, 600 max response.
 * NEVER calls Haiku — this is the user-facing quality layer.
 * ─────────────────────────────────────────────────────────
 */

import { callClaude } from './claudeService';
import { type Memory } from './memoryService';

export interface AgentContext {
  episodic: Memory[];
  semantic: Memory[];
  reflection: Memory | null;
}

// ─── Build Context String (≤800 tokens) ──────────────────

export function buildContextString(ctx: AgentContext): string {
  const parts: string[] = [];

  if (ctx.episodic.length > 0) {
    parts.push('📍 Recent experiences:');
    ctx.episodic.forEach(m => {
      parts.push(`  • ${m.content.slice(0, 120)}`);
    });
  }

  if (ctx.semantic.length > 0) {
    parts.push('\n🧠 User preferences & traits:');
    ctx.semantic.forEach(m => {
      const label = m.label ? `[${m.label}] ` : '';
      parts.push(`  • ${label}${m.content.slice(0, 100)}`);
    });
  }

  if (ctx.reflection) {
    parts.push('\n💡 Behavioral insight:');
    parts.push(`  ${ctx.reflection.content.slice(0, 200)}`);
  }

  return parts.join('\n').slice(0, 3200); // ~800 tokens at ~4 chars/token
}

// ─── Chat (Claude Sonnet) ─────────────────────────────────

export async function chat(params: {
  message: string;
  context: AgentContext;
}): Promise<string> {
  const contextStr = buildContextString(params.context);

  const systemPrompt = `You are a personalized AI assistant with memory. Use the context below to give responses that reflect what you know about this user. Be natural — don't explicitly narrate memory recall unless relevant.

[USER CONTEXT]
${contextStr || 'No prior context yet — this is the start of our conversation.'}`;

  return callClaude('chat', params.message, 600, systemPrompt);
}
