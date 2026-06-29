# Sutradhaar — Demo Script (2–3 min)

> One coherent fictional plant — **Meghana Petrochemicals CDU-1**. Hero asset **P-101A** (crude charge pump). Every document references the same tags, so the graph lights up. Record mobile for Scenes 1–2, desktop for 3–7.

**Setup:** `cd sutradhaar && pnpm dev`. With keys + `pnpm ingest`, everything is live; with no keys, the visuals/dashboards run on the deterministic demo snapshot and the agents show the offline timeline/patterns/example.

---

### Scene 0 — The hook (10s, voiceover over `/about`)
> "Plants run on 8–12 disconnected document systems. Teams lose 35% of their time searching, and 25% of expert knowledge is about to retire. Sutradhaar turns all of it into one Plant Brain you can ask."

### Scene 1 — Field Copilot, 2 a.m. (`/`, phone) — 35s
1. Tap the example: **"Why does P-101A keep tripping? Is there a recurring failure pattern?"**
2. Watch it stream: a grounded answer with inline **[DOC-ID]** citations, a **confidence badge (~High)**, and source chips — `⬡` marks the ones found via the **knowledge graph**.
3. Call out the **auto-surfaced safety warning** from the 2019 near-miss `[NM-2019-014]`.
4. **Tap a citation** → the **citation viewer opens with P-101A highlighted in context** (the "P&ID opens with the tag highlighted" moment).

> Trust beat: ask a refusal question — **"What's the vibration trip set point for compressor K-501?"** → it says **INSUFFICIENT_EVIDENCE** instead of fabricating. "A hallucinated torque spec gets people hurt."

### Scene 2 — Knowledge graph (`/graph`) — 25s
1. Hit **Focus P-101A**. The subgraph lights up: P&ID ↔ work orders ↔ OEM manual ↔ vibration report ↔ the 2019 near-miss ↔ an SOP gap.
2. "This cross-document linkage is exactly what no single team member sees." Click a document node → **Open document**.

### Scene 3 — RCA agent (`/rca`) — 25s
1. P-101A is selected → a **failure timeline 2019 → 2025** renders instantly (left), and the **cited RCA** streams (right): one recurring mechanism — suction transients at tank changeover → dry-running → seal failure/trips — with prioritised recommendations.
2. "It connected five documents spanning six years that no individual would connect."

### Scene 4 — Compliance + evidence pack (`/compliance`) — 25s
1. The dashboard flags **V-201's PSV test overdue** and **TK-402's PESO items** — status computed live against today.
2. Click **Evidence pack →** on V-201 → a formatted **audit evidence document**. Hit **Print / Save as PDF**. "One click turns the records into an audit-ready pack."

### Scene 5 — Proactive lessons (`/lessons`) — 15s
1. The detected **systemic pattern** on P-101A (4 events, unclosed SOP action) is already shown. Hit **Run proactive scan** → the agent writes the **proactive warning** to push to the field before the next changeover.

### Scene 6 — Knowledge-cliff capture (`/capture`) — 20s
1. R. K. Sharma's interview transcript is pre-loaded. Click **Capture knowledge** (or **Load example**) → it extracts the **slow-changeover practice**, proposes a **paste-ready SOP-OP-014 addition**, and writes **graph additions**.
2. "Before Mr. Sharma left, we captured 30 years of his knowledge. It's still working the night shift."

### Scene 7 — Proof (`/eval`) — 20s
1. The dashboard: **~94% accuracy · citation precision/recall · ~8s vs 25 min traditional search (~185× faster)**, broken down by category, with a refusal-correctness column.
2. "Half the score is demonstrated impact. Here it is, measured."

### Close (5s)
> "Sutradhaar — the institutional memory that never retires."

---

## Backup Q&A
- **Is the graph real?** Yes — Neo4j with Cypher GraphRAG when configured; the demo snapshot is a deterministic projection of the same corpus so it renders without cloud keys.
- **How do you stop hallucination?** Answers are constrained to cited source docs + graph facts, carry a calibrated confidence, and refuse when grounding is weak (a scored feature, shown live).
- **Does it scale / cost?** Model tiering (Haiku → Sonnet → Opus) + prompt caching; durable ingestion; serverless. See `/about`.
