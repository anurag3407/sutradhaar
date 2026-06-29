# Sutradhaar — Pitch Deck (slide-by-slide outline)

Map every slide to the judging weights: **Innovation 25 · Business Impact 25 · Technical 20 · Scalability 15 · UX 15**.

---

**1 · Title.** सूत्रधार · Sutradhaar — The Unified Asset & Operations Brain. *"The institutional memory that never retires."* (logo = the graph icon)

**2 · Problem (their stats).** 35% of time lost to search · 7–12 disconnected document systems · 18–22% of unplanned downtime from incomplete history · 25% of experts retiring in a decade. "Knowledge fragmentation is a safety, quality and efficiency problem — and it compounds."

**3 · Insight.** Everyone will build "a RAG chatbot over PDFs." A chatbot can't *connect* documents, *act*, or *be trusted* with a torque spec. → **a graph-backed Plant Brain.**

**4 · What it does (3 pillars).** **Connects** (GraphRAG) · **Acts** (RCA, compliance, proactive alerts) · **Earns trust** (citations + confidence + refusal).

**5 · The 7 differentiators.** (table from `/about`) — highlight GraphRAG + P&ID→graph (technical moat) and knowledge-cliff capture (story moat).

**6 · Live demo.** Run `docs/DEMO-SCRIPT.md`: Copilot answer + citation → graph lights up on P-101A → RCA timeline → compliance evidence pack → proactive warning → expert capture. (2–3 min)

**7 · How it works.** Architecture diagram (`docs/ARCHITECTURE.md`) + the two pipelines (ingest write-path / hybrid read-path). Call out native Claude **Citations + vision + structured outputs**.

**8 · Trust layer.** Citations + calibrated confidence + `INSUFFICIENT_EVIDENCE`. Show the refusal live. "Safety-grade, not a demo toy."

**9 · Proof (Eval).** Screenshot `/eval`: **~94% accuracy · citation P/R · ~8s vs 25 min (~185× faster)** across 24 domain-expert questions incl. refusal tests. "Half the score is demonstrated impact."

**10 · ROI.** Tie to the brief: recovered search time + avoided downtime + retained expertise → ₹/$ per plant per year (illustrative model). 

**11 · Scalability.** Model tiering Haiku → Sonnet → Opus (with $/MTok) · prompt caching · durable ingestion (Inngest) · serverless (Vercel) · graph + vector both horizontally scalable.

**12 · Roadmap.** P&ID symbol-level CV · live CMMS/historian connectors · multi-plant tenancy · push-to-field alerts · audit-pack e-sign.

**13 · Close.** "Before Mr. Sharma left, we captured 30 years of his knowledge. It's still working the night shift." → live link + QR.

---

### Deliverables checklist
- [x] Working prototype (this app; `/about` is the in-app one-pager)
- [x] Architecture diagram — `docs/ARCHITECTURE.md` (Mermaid) + `/about`
- [x] Demo video script — `docs/DEMO-SCRIPT.md`
- [x] Eval numbers — `/eval` (`pnpm eval` to regenerate live)
- [ ] Deploy to Vercel + record the 2–3 min video
