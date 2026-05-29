# Mem1 — Cognitive Memory Layer for AI Agents

> A structured, multi-layered memory architecture that replaces naive chat-history retrieval with importance-weighted, reflective, and semantically-aware persistence — inspired by human cognition.

---

## Table of Contents

- [What is Mem1](#what-is-mem1)
- [The Problem it Solves](#the-problem-it-solves)
- [Architecture](#architecture)
- [Memory Types](#memory-types)
- [Core Pipeline](#core-pipeline)
- [Model Routing](#model-routing)
- [Hybrid Retrieval Formula](#hybrid-retrieval-formula)
- [Heuristic Pre-filter](#heuristic-pre-filter)
- [Reflection Engine](#reflection-engine)
- [API Reference](#api-reference)
- [Tech Stack](#tech-stack)
- [Database Schema](#database-schema)
- [Project Structure](#project-structure)
- [Setup](#setup)
- [Eval & Benchmarking](#eval--benchmarking)

---

## What is Mem1

Mem1 is a **cognitive memory layer** for AI agents. It sits between the user and an LLM, giving the agent:

- **Episodic memory** — a record of what happened ("User said they have a Google interview Friday")
- **Semantic memory** — extracted stable preferences and traits ("User prefers bullet-point answers")
- **Reflective memory** — periodically synthesized behavioral insights ("User consistently prioritizes practical over theoretical guidance")

The agent retrieves the most relevant memories for each query and injects them as structured context before calling the LLM. The result: an agent that **evolves and personalizes** over time rather than starting fresh every session.

---

## The Problem it Solves

Most "memory-enabled" AI systems do one of two things:

1. **Dump the entire chat history** into the prompt — expensive, noisy, and doesn't scale
2. **Store everything in a vector DB equally** — treats "hi" the same as "I have a Google interview on Friday"

Mem1 addresses both problems:
- Importance scoring filters out low-signal messages before storage
- A hybrid retrieval formula (vector similarity + importance + recency) surfaces the right memories at query time
- Periodic reflection distills raw memories into actionable behavioral insights

---

## Architecture

```
User Message
     │
     ▼
┌─────────────────────────────────┐
│         /api/chat               │
│                                 │
│  1. Embed message (Gemini)      │
│  2. Score importance (Haiku)    │
│  3. Classify semantic? (Haiku)  │
│  4. Store episodic memory       │
│  5. Store semantic (if found)   │
│  6. Trigger reflection? (Haiku) │
│  7. Retrieve top-5 memories     │
│  8. Build context string        │
│  9. Call Claude Sonnet          │
└─────────────────────────────────┘
     │
     ▼
Agent Response + Memory Trace
```

---

## Memory Types

| Type | Description | Example |
|---|---|---|
| `episodic` | Concrete events, facts, and interactions | "User mentioned they're studying PyTorch" |
| `semantic` | Stable preferences, goals, and traits | "User prefers concise bullet-point answers" |
| `reflection` | Synthesized behavioral insights from batches of memories | "User consistently prioritizes practical ML guidance over theory" |

---

## Core Pipeline

### 1. `lib/claudeService.ts` — Model Routing Gateway
Single entry point for all Anthropic API calls. Enforces strict model separation. Never bypassed.

### 2. `lib/embeddingService.ts` — Embedding Gateway  
Single entry point for all Gemini embedding calls. Includes a sliding-window rate limiter (5 req/min for free tier). All vectors are 768-dimensional from `text-embedding-004`.

### 3. `lib/memoryService.ts` — Core Memory Engine
- `getHeuristicScore()` — deterministic pre-filter, no LLM call
- `scoreImportance()` — Haiku importance scoring (only if heuristic returns null)
- `classifySemantic()` — Haiku binary classification + label extraction
- `storeMemory()` — embeds + scores + persists to Supabase
- `retrieveMemories()` — hybrid pgvector + importance + recency retrieval

### 4. `lib/reflectionService.ts` — Reflection Engine
Triggered when N new memories have been stored since the last reflection (default: 5), with a 10-minute debounce. Calls Haiku to synthesize a behavioral insight and extract graph entities. Result is cached — the `/api/memories/graph` endpoint serves it with zero LLM calls.

### 5. `lib/agentService.ts` — Context Assembly + Chat
Assembles a structured context string from episodic, semantic, and reflection memories (≤800 token budget). Calls Claude Sonnet for the user-facing response. Never calls Haiku.

---

## Model Routing

Enforced via `MODEL_MAP` in `claudeService.ts`:

| Task | Model | Max Tokens | Why |
|---|---|---|---|
| `chat` | `claude-sonnet-4-5` | 600 | User-facing — quality matters |
| `score` | `claude-haiku-4-5` | 5 | Returns a single digit |
| `classify` | `claude-haiku-4-5` | 80 | JSON with boolean + short label |
| `reflect` | `claude-haiku-4-5` | 200 | Summarization, not generation |
| `extract` | `claude-haiku-4-5` | 150 | Entity list extraction |

**Cost control rule:** Sonnet is only ever called once per user message. All background intelligence (scoring, classification, reflection) is Haiku. Graph endpoint has zero LLM calls (pure cache read).

---

## Hybrid Retrieval Formula

```
final_score = 0.5 × vector_similarity
            + 0.3 × importance
            + 0.2 × recency
```

**How it works:**
1. Query is embedded via Gemini
2. pgvector RPC (`match_memories`) returns top-20 candidates by cosine similarity
3. Each candidate is re-scored with the formula above
4. Top-5 results are returned to the agent

**Recency formula:** `recency = 1 / (1 + days_since_created)`  
A memory created today scores 1.0; one created 9 days ago scores ~0.1.

**Why these weights?**  
Vector similarity is the primary signal (0.5) because semantic relevance is most important. Importance (0.3) ensures high-signal memories (scored by Haiku or heuristic) surface even when not perfectly query-aligned. Recency (0.2) is a tiebreaker that prevents stale memories from dominating.

---

## Heuristic Pre-filter

Before calling any LLM for importance scoring, a deterministic rule fires:

```typescript
// Pure greetings → 0.1, skip LLM entirely
SKIP_PATTERN = /^(hi|hello|ok|okay|thanks|yes|no|sure|lol|...)$/i

// Short messages (< 10 words) with high-signal keywords → 0.7
HIGH_IMPORTANCE_KEYWORDS = ['interview', 'deadline', 'prefer', 'always', 'never',
  'internship', 'career', 'goal', 'hate', 'love', 'need', 'plan', ...]

// Short messages without keywords → 0.4
// Long messages (≥ 10 words) → null → Haiku call
```

**Result in benchmarks:** 100% of heuristic-eligible messages resolved without any LLM call. Measured heuristic hit rate: **100%** across 12 test cases. MAE vs ground truth: **0.000**.

---

## Reflection Engine

Reflection is triggered after every 5 new non-reflection memories, with a 10-minute debounce to avoid repeated synthesis during rapid conversations.

**Prompt sent to Haiku (max 200 tokens):**
```
Analyze these memories and generate 1 concise behavioral insight about this user.
Focus on patterns, not single events. Max 25 words.
Return JSON: {"insight": "...", "confidence": 0.0-1.0}
```

**Graph entity extraction (max 150 tokens):**
Simultaneously extracts named entities and relationships to populate the memory graph, cached in the `memory_graph` table.

---

## API Reference

| Method | Route | Description |
|---|---|---|
| `POST` | `/api/chat` | Main pipeline: message → embed → store → retrieve → Sonnet |
| `GET` | `/api/memories` | List memories. Query: `?type=episodic\|semantic\|reflection&limit=N` |
| `POST` | `/api/reflect` | Manually trigger reflection `{ "force": true }` |
| `GET` | `/api/memories/graph` | Cached graph data. Zero LLM calls. |
| `POST` | `/api/demo/reset` | Clear all demo user data |
| `GET` | `/api/evals/results` | Serve benchmark JSON files from `evals/results/` |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript 5 |
| Styling | Tailwind CSS + Vanilla CSS custom properties |
| LLM (chat) | Anthropic Claude Sonnet 4.5 |
| LLM (background) | Anthropic Claude Haiku 4.5 |
| Embeddings | Google Gemini `text-embedding-004` (768 dims) |
| Vector DB | Supabase PostgreSQL + `pgvector` extension |
| Vector index | IVFFlat cosine similarity |
| Data fetching | SWR (React) |
| Eval runner | `tsx` (TypeScript script runner) |

---

## Database Schema

### `memories`
```sql
id          uuid PRIMARY KEY
user_id     text NOT NULL         -- hardcoded 'demo-user'
session_id  text
type        text                  -- 'episodic' | 'semantic' | 'reflection'
content     text NOT NULL
label       text                  -- semantic label extracted by Haiku
importance  float8 DEFAULT 0.5   -- 0.0-1.0
embedding   vector(768)          -- Gemini text-embedding-004
created_at  timestamptz
updated_at  timestamptz
```

### `memory_graph`
```sql
user_id     text PRIMARY KEY
nodes       jsonb                 -- [{id, label, importance}]
edges       jsonb                 -- [{source, target, weight}]
computed_at timestamptz
```

### `match_memories` RPC
```sql
-- pgvector cosine similarity search
match_memories(query_embedding vector, match_count int, user_id_filter text)
RETURNS TABLE(id, content, type, importance, similarity, created_at)
```

---

## Project Structure

```
Mem1/
├── app/
│   ├── api/
│   │   ├── chat/route.ts         Main message pipeline
│   │   ├── memories/route.ts     Memory listing
│   │   ├── memories/graph/route.ts  Cached graph
│   │   ├── reflect/route.ts      Manual reflection trigger
│   │   ├── demo/reset/route.ts   Demo reset
│   │   └── evals/results/route.ts   Benchmark results
│   ├── evals/page.tsx            Benchmark dashboard UI
│   ├── globals.css               Design system tokens
│   ├── layout.tsx
│   └── page.tsx                  Main app split-view
├── components/
│   ├── chat/
│   │   ├── ChatPanel.tsx
│   │   ├── ChatInput.tsx
│   │   └── MessageBubble.tsx     Includes memory trace drawer
│   └── dashboard/
│       ├── DashboardPanel.tsx    Tab container + auto-refresh
│       ├── ReflectionPanel.tsx   Hero panel with pulse animation
│       ├── TimelineView.tsx      Chronological memory list
│       ├── ImportanceHeatmap.tsx Importance-sorted grid
│       └── MemoryGraph.tsx       Canvas 2D graph visualization
├── lib/
│   ├── claudeService.ts          Anthropic model routing gateway
│   ├── embeddingService.ts       Gemini embedding + rate limiter
│   ├── memoryService.ts          Core memory engine
│   ├── reflectionService.ts      Reflection + graph pipeline
│   ├── agentService.ts           Context assembly + Sonnet chat
│   └── supabaseServer.ts         Service role client
├── evals/
│   ├── types.ts                  Shared eval types
│   ├── utils.ts                  Helpers: MAE, Recall@K, MRR, cosine sim
│   ├── layer1-importance.ts      Importance scoring evals
│   ├── layer2-semantic.ts        Semantic extraction evals
│   ├── layer3-retrieval.ts       Retrieval quality evals
│   ├── layer4-e2e.ts             End-to-end agent response evals
│   └── results/                  Saved benchmark JSON files
├── scripts/
│   └── run-evals.ts              Eval runner (3 cost tiers)
└── supabase/
    ├── migrations/001_init.sql   Tables + pgvector
    └── migrations/002_rpc.sql    match_memories function
```

---

## Setup

### 1. Create Supabase project
Go to [supabase.com](https://supabase.com) → New Project (free tier is fine).

### 2. Run SQL migrations
In Supabase SQL Editor → New Query:
1. Run `supabase/migrations/001_init.sql`
2. Run `supabase/migrations/002_rpc.sql`

### 3. Create `.env.local`
```env
ANTHROPIC_API_KEY=sk-ant-...
GEMINI_API_KEY=AIza...
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

### 4. Run
```bash
npm install
npm run dev
# Open http://localhost:3000
```

---

## Eval & Benchmarking

See [Benchmarks.md](./Benchmarks.md) for full benchmark results with numbers.

```bash
npm run eval          # $0   — heuristic tests only (run on every commit)
npm run eval:pr       # ~$0.01 — layers 1-3 (run on PR merge)
npm run eval:full     # ~$0.10 — all 4 layers (run weekly / pre-demo)
```

Results are saved as JSON to `evals/results/` and visualized at `http://localhost:3000/evals`.
