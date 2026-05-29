-- ============================================================
-- Mem1 RPC Functions Migration
-- Run this AFTER 001_init.sql
-- ============================================================

-- match_memories: vector cosine similarity search
-- Used by hybrid retrieval in memoryService.ts
CREATE OR REPLACE FUNCTION match_memories(
  query_embedding vector(768),
  match_count     int,
  user_id_filter  text
)
RETURNS TABLE (
  id          uuid,
  user_id     text,
  session_id  text,
  type        text,
  content     text,
  label       text,
  importance  float,
  created_at  timestamptz,
  updated_at  timestamptz,
  similarity  float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    m.id,
    m.user_id,
    m.session_id,
    m.type,
    m.content,
    m.label,
    m.importance,
    m.created_at,
    m.updated_at,
    1 - (m.embedding <=> query_embedding) AS similarity
  FROM memories m
  WHERE m.user_id = user_id_filter
    AND m.embedding IS NOT NULL
  ORDER BY m.embedding <=> query_embedding
  LIMIT match_count;
$$;
