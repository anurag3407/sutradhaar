-- Sutradhaar — vector store schema (Supabase Postgres + pgvector)
-- Run once against your Supabase project (SQL editor) or via `pnpm db:push`.

create extension if not exists vector;

-- One row per ingested document.
create table if not exists documents (
  id          uuid primary key default gen_random_uuid(),
  doc_id      text unique not null,         -- e.g. 'WO-2024-0312'
  doc_type    text not null,                -- work_order | inspection | pid | sop | manual | incident | regulation | register | overview
  title       text,
  source_path text,
  raw_text    text,
  metadata    jsonb default '{}'::jsonb,     -- equipmentTags, date, summary, extraction stats
  created_at  timestamptz default now()
);

-- One row per chunk, with its embedding (voyage-3 = 1024 dims).
create table if not exists chunks (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  doc_id      text not null,
  chunk_index int  not null,
  content     text not null,
  embedding   vector(1024),
  metadata    jsonb default '{}'::jsonb,     -- equipmentTags, headings, char offsets (provenance)
  created_at  timestamptz default now()
);

-- Approximate-NN index for fast cosine similarity search.
create index if not exists chunks_embedding_hnsw
  on chunks using hnsw (embedding vector_cosine_ops);

create index if not exists chunks_doc_id_idx on chunks (doc_id);
create index if not exists documents_doc_type_idx on documents (doc_type);

-- Hybrid-retrieval helper: top-N chunks by cosine similarity.
-- similarity = 1 - cosine_distance, so higher = closer.
create or replace function match_chunks (
  query_embedding vector(1024),
  match_count int default 8,
  filter_doc_ids text[] default null   -- optional: restrict to a set of doc_ids (e.g. from a graph hop)
)
returns table (
  id uuid,
  document_id uuid,
  doc_id text,
  chunk_index int,
  content text,
  metadata jsonb,
  similarity float
)
language sql stable
as $$
  select
    c.id, c.document_id, c.doc_id, c.chunk_index, c.content, c.metadata,
    1 - (c.embedding <=> query_embedding) as similarity
  from chunks c
  where c.embedding is not null
    and (filter_doc_ids is null or c.doc_id = any(filter_doc_ids))
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
