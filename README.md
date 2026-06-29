# Sutradhaar — The Unified Asset & Operations Brain

> **सूत्रधार** — "the one who holds the threads together."
> An AI **Industrial Knowledge Intelligence** platform: it ingests a plant's scattered documents — P&IDs, work orders, SOPs, inspections, incidents, regulations — builds one **knowledge graph**, and makes their collective intelligence queryable, actionable, and continuously updated at the point of need.
>
> **"The institutional memory that never retires."**

Hackathon project. The full strategy, architecture, and roadmap live in **[PLAN.md](./PLAN.md)**.

## Why it wins
1. **GraphRAG, not just RAG** — answers questions that require connecting many documents.
2. **Agentic** — runs Root-Cause Analysis, builds compliance evidence packs, pushes proactive safety warnings.
3. **Safety-grade trust** — every answer carries **citations + a confidence score + an "I don't know" path** (native Claude Citations). No hallucinated torque specs.
4. **Knowledge-cliff capture** — preserves the tacit knowledge of retiring experts.
5. **Quantified** — an eval dashboard proves answer accuracy, citation precision, and time-to-answer vs traditional search.

## Features (routes)
| Route | What it is |
|---|---|
| `/` | **Field Copilot** — GraphRAG chat, streaming, inline citations, confidence, refusal |
| `/graph` | **Knowledge-graph explorer** — force-directed; focus a tag and the subgraph lights up |
| `/doc/[id]` | **Citation viewer** — source doc with the cited passage + equipment tag highlighted |
| `/rca` | **RCA agent** — failure timeline + connected-the-dots root-cause (cited) |
| `/compliance` | **Compliance** — date-aware gap detection (OISD/PESO/Factory Act) |
| `/evidence/[tag]` | **Audit evidence pack** — one-click, printable → PDF |
| `/lessons` | **Lessons-learned** — systemic-pattern detection + proactive warnings (cron-ready) |
| `/capture` | **Expert capture** — interview → practices + SOP addition + graph additions |
| `/eval` | **Eval dashboard** — accuracy · citation P/R · time-to-answer vs search |
| `/about` | Architecture, the 7 differentiators, model tiering, ROI |

## Repo layout
```
economic times/
├── PLAN.md                 # living strategy + roadmap (read this)
├── README.md               # you are here
├── data/
│   ├── corpus/             # the demo plant (Meghana CDU-1) — 21 interlinked docs
│   │   ├── equipment-register.json
│   │   ├── plant-overview.md
│   │   ├── pids/           # P&ID line/equipment/instrument lists
│   │   ├── work-orders/    # maintenance history
│   │   ├── inspections/    # vibration, PSV, vessel inspections
│   │   ├── incidents/      # incidents & near-misses
│   │   ├── sops/           # operating procedures
│   │   ├── manuals/        # OEM manual excerpts
│   │   └── regulations/    # OISD / PESO / Factory Act (paraphrased)
│   └── benchmark/
│       └── questions.json  # 24 domain-expert eval questions (+ refusal tests)
└── sutradhaar/             # Next.js 16 app (App Router, TS, Tailwind 4)
    ├── src/app/            # Copilot (/), graph, doc, rca, compliance, evidence,
    │                       #   lessons, capture, eval, about + /api/* route handlers
    ├── src/lib/
    │   ├── ingest/         # classify → extract → chunk → embed → graph (write path)
    │   ├── retrieve/       # planner + hybrid graph/vector retrieval (read path)
    │   ├── agent/          # copilot · rca · lessons · capture · confidence
    │   ├── data/           # compliance register · patterns · timeline
    │   └── demo/           # deterministic snapshot (offline graph + docs + eval)
    └── scripts/            # db:push · ingest · snapshot · eval · check
```

The app is **live-first, demo-fallback**: with services configured + `pnpm ingest`, it reads the real Neo4j graph + pgvector; with no keys, every visual and dashboard renders from a deterministic snapshot derived from the corpus (and the agents need only an Anthropic key).

The corpus is **one coherent fictional plant** (Meghana Petrochemicals CDU-1 + LPG storage). Every document references the same equipment tags (`P-101A`, `V-201`, `C-301`, `TK-402`…), so the knowledge graph lights up with real cross-document links — which is exactly what the judging rewards ("knowledge graph linkage completeness", "cross-functional knowledge discovery").

## Tech stack
| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, TS), Tailwind 4, shadcn/ui |
| LLM | **Official `@anthropic-ai/sdk`** — Citations, vision (PDF/P&ID), structured outputs, adaptive thinking |
| Models | `claude-haiku-4-5` (classify) → `claude-sonnet-4-6` (extract) → `claude-opus-4-8` (agents) |
| Embeddings | Voyage AI (`voyage-3`) |
| Vectors + storage + auth | Supabase (Postgres + pgvector) |
| Knowledge graph | Neo4j AuraDB + Cypher |
| Durable ingestion + cron agent | Inngest / Vercel Cron |
| Graph viz / doc rendering | `d3-force` (SVG) / `marked` |
| Deploy | Vercel |

## Setup
```bash
cd sutradhaar
pnpm install
pnpm dev                       # http://localhost:3000 — runs on the demo snapshot, no keys needed
```

**Offline demo** works out of the box: the graph, citation viewer, compliance, eval and pattern detection run on the committed deterministic snapshot (`pnpm snapshot` / `pnpm eval:sample` regenerate it). The Copilot / RCA / Lessons / Capture **agents** additionally need an Anthropic key.

**Full live system** (real graph + vectors + measured eval):
```bash
cp .env.example .env.local     # Anthropic, Voyage, Neo4j AuraDB, Supabase (all free tiers)
pnpm db:push                   # apply the pgvector schema
pnpm check                     # ping all services
pnpm ingest                    # ingest the corpus → Neo4j + pgvector
pnpm eval                      # run the benchmark → /eval shows live numbers
```

## Status
**All phases complete (0–7).** Ingestion spine, GraphRAG Copilot, knowledge-graph explorer + citation viewer, RCA + compliance + evidence packs, lessons-learned + expert-capture, and the eval dashboard — `tsc` clean, `next build` green (18 routes), offline demo verified. Remaining: provision keys + `pnpm ingest` for the live path, deploy to Vercel, record the demo video. See [PLAN.md §10](./PLAN.md) for the detailed status and [docs/](./docs) for the architecture, deck and demo script.
