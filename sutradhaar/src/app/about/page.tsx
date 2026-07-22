/**
 * About / Architecture — the judge-facing one-pager: thesis, differentiators,
 * architecture, model tiering, and ROI. Doubles as the in-app architecture
 * deliverable. Pulls live graph + eval numbers so it stays honest.
 */
import Link from "next/link";
import { demoStats } from "@/lib/demo";
import { MODELS, PRICING } from "@/lib/models";
import evalResults from "@/lib/demo/eval-results.json";

export const dynamic = "force-dynamic";

const DIFFERENTIATORS = [
  { t: "GraphRAG, not just vector RAG", d: "Entities linked across document types answer questions no single document contains.", w: "Innovation · Technical" },
  { t: "P&ID / drawing → graph", d: "Engineering drawings become queryable nodes, tags, lines and instruments — not dead PDFs.", w: "Innovation · wow" },
  { t: "Safety-grade trust layer", d: "Every answer carries citations + a calibrated confidence + an explicit “I don’t know”.", w: "Impact · UX" },
  { t: "Agentic workflows", d: "RCA, compliance gap-detection with auto evidence packs, proactive lessons-learned alerts.", w: "Innovation · Impact" },
  { t: "Knowledge-cliff capture", d: "Turns a retiring expert’s interview into graph nodes + an SOP step before it’s lost.", w: "Innovation · Impact" },
  { t: "Quantified eval dashboard", d: "Accuracy, citation precision/recall, time-to-answer vs traditional search — measured.", w: "Impact · rigor" },
  { t: "Field-first mobile UX", d: "Built for the technician at the asset at 2 a.m., not only the engineer at a desk.", w: "UX · Impact" },
];

const STACK = [
  "Next.js 16 (App Router, TS)", "Tailwind 4", "official @anthropic-ai/sdk",
  "Claude Citations + vision + structured outputs", "Voyage embeddings", "Supabase Postgres + pgvector",
  "Neo4j AuraDB (Cypher GraphRAG)", "Inngest / Vercel Cron", "d3-force graph viz", "Vercel",
];

export default function AboutPage() {
  const g = demoStats();
  const a = (evalResults as { aggregate: { answerAccuracy: number; avgLatencySec: number; traditionalSearchSec: number } }).aggregate;
  const speedup = Math.round(a.traditionalSearchSec / a.avgLatencySec);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      {/* hero */}
      <h1 className="text-2xl font-bold tracking-tight text-neutral-50">Sutradhaar — the Plant Brain</h1>
      <p className="mt-1 text-sm text-neutral-400">सूत्रधार — “the one who holds the threads together.” The institutional memory that never retires.</p>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-300">
        Most teams build “a RAG chatbot over PDFs.” We build a <b className="text-neutral-100">graph-backed Plant Brain</b> that does three things a chatbot can’t:
        <b className="text-sky-300"> connects</b> documents (GraphRAG), <b className="text-sky-300"> acts</b> (RCA, compliance, proactive alerts), and
        <b className="text-sky-300"> earns trust</b> (citations + confidence + refusal — because a hallucinated torque spec gets people hurt).
      </p>

      {/* live stats */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={`${g.equipment}`} label="equipment nodes" />
        <Stat value={`${g.documents}`} label="documents linked" />
        <Stat value={`${g.relationships}`} label="graph relationships" />
        <Stat value={`${Math.round(a.answerAccuracy * 100)}%`} label={`accuracy · ~${speedup}× faster`} />
      </div>

      {/* differentiators */}
      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-400">The 7 differentiators</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {DIFFERENTIATORS.map((x, i) => (
          <div key={i} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-semibold text-sky-400">{i + 1}</span>
              <span className="font-medium text-neutral-100">{x.t}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-neutral-400">{x.d}</p>
            <p className="mt-1.5 text-[10px] uppercase tracking-wide text-neutral-600">{x.w}</p>
          </div>
        ))}
      </div>

      {/* architecture */}
      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-400">Architecture</h2>
      <div className="space-y-2 text-xs">
        <Layer color="border-sky-500/40 bg-sky-500/5" title="Frontend — Next.js 16 (mobile-first PWA)" items={["Field Copilot (chat)", "Graph explorer", "Citation viewer", "RCA / Compliance / Lessons / Capture", "Eval dashboard"]} />
        <Arrow />
        <Layer color="border-violet-500/40 bg-violet-500/5" title="Agents & Route Handlers (SSE / NDJSON streaming)" items={["Copilot (GraphRAG)", "RCA agent", "Compliance engine", "Lessons-learned (cron)", "Expert-capture"]} />
        <Arrow />
        <Layer color="border-emerald-500/40 bg-emerald-500/5" title="Retrieval — hybrid" items={["Graph traversal (Cypher)", "Vector search (pgvector)", "Citation-enabled source docs"]} />
        <Arrow />
        <Layer color="border-amber-500/40 bg-amber-500/5" title="Stores & Models" items={["Neo4j knowledge graph", "Supabase Postgres + pgvector", "Voyage embeddings", "Claude Haiku → Sonnet → Opus"]} />
      </div>
      <p className="mt-2 text-xs text-neutral-500">Ingestion (write path): classify → extract entities/relationships (Claude vision + structured outputs) → chunk/embed → entity-resolve → upsert graph + vectors.</p>

      {/* model tiering */}
      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-400">Model tiering (cost-at-scale)</h2>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-neutral-900 text-neutral-400"><tr><th className="p-2 font-medium">Stage</th><th className="p-2 font-medium">Model</th><th className="p-2 font-medium">$/1M in</th><th className="p-2 font-medium">$/1M out</th></tr></thead>
          <tbody>
            <TierRow stage="Classify / route" model={MODELS.classify} />
            <TierRow stage="Bulk extraction" model={MODELS.extract} />
            <TierRow stage="Copilot / RCA / Compliance" model={MODELS.agent} />
          </tbody>
        </table>
      </div>

      {/* ROI */}
      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-400">Business impact (tied to the brief)</h2>
      <ul className="space-y-1.5 text-sm text-neutral-300">
        <li>• <b className="text-neutral-100">35% of time</b> in asset-intensive industries goes to searching for information. Cutting an 8–12 system hunt from ~25 min to ~{a.avgLatencySec}s recovers a large share of that.</li>
        <li>• <b className="text-neutral-100">18–22% of unplanned downtime</b> traces to decisions made without full equipment history — exactly what cross-document RCA restores.</li>
        <li>• <b className="text-neutral-100">25% of experienced engineers</b> retire within a decade. Expert-capture converts their tacit knowledge into durable, queryable graph knowledge.</li>
      </ul>

      {/* stack + ctas */}
      <h2 className="mt-8 mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">Stack</h2>
      <div className="flex flex-wrap gap-1.5">
        {STACK.map((s) => <span key={s} className="rounded-full border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-[11px] text-neutral-300">{s}</span>)}
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <Link href="/copilot" className="rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-500">Try the Copilot →</Link>
        <Link href="/graph" className="rounded-lg border border-neutral-700 px-3 py-1.5 text-sm text-neutral-200 hover:border-sky-600">Explore the graph</Link>
        <Link href="/eval" className="rounded-lg border border-neutral-700 px-3 py-1.5 text-sm text-neutral-200 hover:border-sky-600">See the eval numbers</Link>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
      <div className="text-2xl font-semibold text-neutral-50">{value}</div>
      <div className="text-[11px] text-neutral-400">{label}</div>
    </div>
  );
}
function Layer({ title, items, color }: { title: string; items: string[]; color: string }) {
  return (
    <div className={`rounded-xl border p-3 ${color}`}>
      <div className="text-xs font-medium text-neutral-200">{title}</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((i) => <span key={i} className="rounded bg-neutral-950/50 px-2 py-0.5 text-[11px] text-neutral-300">{i}</span>)}
      </div>
    </div>
  );
}
function Arrow() {
  return <div className="text-center text-neutral-600">↓</div>;
}
function TierRow({ stage, model }: { stage: string; model: string }) {
  const p = PRICING[model];
  return (
    <tr className="border-t border-neutral-800/70">
      <td className="p-2 text-neutral-300">{stage}</td>
      <td className="p-2 font-mono text-neutral-400">{model}</td>
      <td className="p-2 text-neutral-400">${p?.input ?? "—"}</td>
      <td className="p-2 text-neutral-400">${p?.output ?? "—"}</td>
    </tr>
  );
}
