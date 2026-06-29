# Sutradhaar — Architecture

> **सूत्रधार** — the graph-backed Plant Brain. This is the architecture deliverable; the in-app version lives at **`/about`**.

## System overview

```mermaid
flowchart TB
  subgraph FE["Frontend · Next.js 16 (App Router, TS, Tailwind) · mobile-first PWA"]
    COP["Field Copilot<br/>(chat)"]
    GR["Graph explorer<br/>(d3-force)"]
    CV["Citation viewer<br/>(/doc/[id])"]
    RCAUI["RCA"]
    COMP["Compliance<br/>+ evidence pack"]
    LES["Lessons-learned"]
    CAP["Expert capture"]
    EVAL["Eval dashboard"]
  end

  subgraph API["Route Handlers · streaming (NDJSON) · Node runtime"]
    A1["/api/copilot"]
    A2["/api/rca"]
    A3["/api/lessons"]
    A4["/api/capture"]
    A5["/api/graph · /api/doc · /api/patterns"]
  end

  subgraph AG["Agents · official @anthropic-ai/sdk"]
    G1["Copilot (GraphRAG)"]
    G2["RCA agent"]
    G3["Lessons-learned engine"]
    G4["Compliance engine (deterministic)"]
    G5["Expert-capture (structured output)"]
  end

  subgraph RET["Hybrid retrieval"]
    R1["Graph traversal (Cypher)"]
    R2["Vector search (pgvector)"]
    R3["Citation-enabled source docs"]
  end

  subgraph DATA["Stores & Models"]
    NEO[("Neo4j AuraDB<br/>knowledge graph")]
    PG[("Supabase Postgres<br/>+ pgvector")]
    VOY["Voyage embeddings"]
    CLA["Claude<br/>Haiku → Sonnet → Opus 4.8"]
  end

  subgraph ING["Ingestion · classify → extract → chunk → embed → entity-resolve → upsert"]
    I1["Claude vision +<br/>structured outputs"]
  end

  FE --> API --> AG --> RET
  R1 --> NEO
  R2 --> PG
  R2 --> VOY
  AG --> CLA
  ING --> NEO
  ING --> PG
  ING --> VOY
  ING --> CLA
```

## Query path (the Copilot)

```mermaid
sequenceDiagram
  participant U as Field tech (phone)
  participant API as /api/copilot
  participant P as Planner (Sonnet)
  participant G as Neo4j (Cypher)
  participant V as pgvector
  participant O as Opus 4.8
  U->>API: "Why does P-101A keep tripping?"
  API->>P: plan retrieval (tags, intent, queries)
  P-->>API: { tags:[P-101A], intent:rca, queries:[...] }
  par hybrid retrieval
    API->>G: neighbours of P-101A (cross-doc links + facts)
    API->>V: semantic search (SOP / OEM passages)
  end
  API->>O: source docs (citations:on) + graph facts + question
  O-->>U: streamed answer + inline [DOC-ID] citations + confidence
  Note over API,U: weak grounding → INSUFFICIENT_EVIDENCE (refusal)
```

## Components

| Layer | Pieces | Notes |
|---|---|---|
| **Ingestion (write)** | `src/lib/ingest/*` | classify (Haiku) → extract entities/relationships (Sonnet + vision + `output_config.format`) → chunk → embed (Voyage) → entity-resolve (MERGE) → upsert Neo4j + pgvector |
| **Retrieval (read)** | `src/lib/retrieve/*` | structured planner → graph hop (`neighborsForTags`) + vector (`searchChunks`) → capped, de-duplicated evidence; `gather.ts` adds a snapshot fallback |
| **Agents** | `src/lib/agent/*` | Copilot, RCA, Lessons (streaming, native Citations, adaptive thinking, refusal); Capture (structured output) |
| **Compliance** | `src/lib/data/compliance.ts` | deterministic, date-aware gap detection → printable evidence pack |
| **Trust layer** | `agent/confidence.ts` | transparent retrieval-grounded confidence + `INSUFFICIENT_EVIDENCE` path |
| **Demo snapshot** | `src/lib/demo/*` + `scripts/build-snapshot.ts` | deterministic graph + doc store derived from the corpus → every view renders offline; live DB stays primary |
| **Eval** | `scripts/eval.ts`, `/eval` | benchmark → accuracy (LLM-judge) + citation P/R + latency vs traditional search |

## Live-first, demo-fallback

Each read path tries the live service and falls back to the deterministic snapshot:

- `/api/graph` → Neo4j `fetchFullGraph()` → `demoGraph()`
- `/api/doc/[id]` → Supabase row → `demoDoc()`
- RCA / Lessons evidence → `neighborsForTags` + Supabase → `demoNeighborsForTags` + snapshot docs

So the visuals + dashboards demo with **no keys**; the agents need only `ANTHROPIC_API_KEY` (not all four services).

## Why these choices
- **Official `@anthropic-ai/sdk`** → first-class **Citations**, native **PDF/P&ID vision**, **structured outputs**, **adaptive thinking**, **prompt caching**.
- **Neo4j** → real Cypher GraphRAG + the graph viz that proves "linkage completeness."
- **Supabase pgvector** → Postgres + vectors + storage + auth, one free tier.
- **Voyage** → recommended embedding pairing for Claude.
- **Model tiering** Haiku → Sonnet → Opus 4.8 → cost-at-scale story (Scalability score).
