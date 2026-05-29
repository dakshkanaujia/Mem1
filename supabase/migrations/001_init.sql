-- ============================================================
-- Mem1 Database Migration
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New Query)
-- ============================================================

-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- Sessions table
-- ============================================================
CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Memories table (all types: episodic, semantic, reflection)
-- ============================================================
CREATE TABLE IF NOT EXISTS memories (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       TEXT NOT NULL DEFAULT 'demo-user',
  session_id    TEXT,
  type          TEXT NOT NULL CHECK (type IN ('episodic', 'semantic', 'reflection')),
  content       TEXT NOT NULL,
  label         TEXT,
  importance    FLOAT DEFAULT 0.5,
  embedding     vector(768),
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Messages table (chat history for UI display only)
-- ============================================================
CREATE TABLE IF NOT EXISTS messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     TEXT NOT NULL DEFAULT 'demo-user',
  session_id  TEXT,
  role        TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content     TEXT NOT NULL,
  memory_ids  UUID[],
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Memory graph cache (recomputed per reflection cycle)
-- ============================================================
CREATE TABLE IF NOT EXISTS memory_graph (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     TEXT NOT NULL DEFAULT 'demo-user',
  nodes       JSONB DEFAULT '[]',
  edges       JSONB DEFAULT '[]',
  computed_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Indexes
-- ============================================================

-- Vector similarity index (IVFFlat for cosine distance)
CREATE INDEX IF NOT EXISTS memories_embedding_idx
  ON memories USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Importance-based retrieval
CREATE INDEX IF NOT EXISTS memories_importance_idx
  ON memories (user_id, type, importance DESC);

-- Recency-based retrieval
CREATE INDEX IF NOT EXISTS memories_recency_idx
  ON memories (user_id, created_at DESC);

-- ============================================================
-- Auto-update updated_at trigger
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE OR REPLACE TRIGGER update_memories_updated_at
  BEFORE UPDATE ON memories
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
