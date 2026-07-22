/**
 * Eval dashboard — quantified proof. Answer accuracy, citation precision/recall,
 * refusal correctness, and time-to-answer vs traditional cross-system search,
 * over the domain-expert benchmark. The "demonstrated improvement" half of the
 * score. Reads the latest results file (sample committed; `pnpm eval` overwrites).
 */
import Link from "next/link";
import results from "@/lib/demo/eval-results.json";

export const dynamic = "force-dynamic";

interface QResult {
  id: string; category: string; difficulty: string; question: string; requiresGraph: boolean;
  score: number; correct: boolean; refusalExpected: boolean; refusedCorrectly: boolean | null;
  citationPrecision: number; citationRecall: number; requiredDocs: number; citedDocs: number;
  latencyMs: number; confidence: number; expectedConfidence: string; note?: string;
}
interface EvalData {
  meta: { name: string; version: string; model: string; embedding: string; ranAt: string; totalQuestions: number; kind: string; note: string };
  aggregate: {
    answerAccuracy: number; citationPrecision: number; citationRecall: number; refusalCorrectness: number;
    avgLatencyMs: number; avgLatencySec: number; traditionalSearchSec: number; costUSD: number;
    byCategory: Record<string, { n: number; accuracy: number }>;
  };
  results: QResult[];
}

const data = results as unknown as EvalData;

const CAT_LABEL: Record<string, string> = {
  factual: "Factual", cross_document: "Cross-document", rca: "RCA", compliance: "Compliance", knowledge_gap: "Knowledge gap", refusal: "Refusal (trust)",
};

function pct(x: number) { return `${Math.round(x * 100)}%`; }

export default function EvalPage() {
  const a = data.aggregate;
  const speedup = Math.round(a.traditionalSearchSec / a.avgLatencySec);

  const metrics = [
    { label: "Answer accuracy", value: pct(a.answerAccuracy), cls: "text-emerald-300", sub: "LLM-judge vs gold answers" },
    { label: "Citation precision", value: pct(a.citationPrecision), cls: "text-sky-300", sub: "cited docs that were relevant" },
    { label: "Citation recall", value: pct(a.citationRecall), cls: "text-sky-300", sub: "needed docs that were cited" },
    { label: "Refusal correctness", value: pct(a.refusalCorrectness), cls: "text-fuchsia-300", sub: "correctly declined to guess" },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href="/copilot" className="text-neutral-400 hover:text-neutral-100">← Copilot</Link>
        <span className="font-semibold tracking-tight">Eval Dashboard</span>
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${data.meta.kind === "live" ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30" : "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"}`}>
          {data.meta.kind === "live" ? "live run" : "sample run"}
        </span>
        <span className="ml-auto text-[11px] text-neutral-500">{data.meta.model} · {data.meta.embedding} · {data.meta.totalQuestions} questions</span>
      </div>

      {/* headline */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
            <div className={`text-3xl font-semibold ${m.cls}`}>{m.value}</div>
            <div className="mt-0.5 text-xs font-medium text-neutral-300">{m.label}</div>
            <div className="text-[10px] text-neutral-500">{m.sub}</div>
          </div>
        ))}
      </div>

      {/* time-to-answer hero */}
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="rounded-xl border border-neutral-800 bg-gradient-to-br from-sky-950/40 to-neutral-900 p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-neutral-400">Time to answer</div>
          <div className="mt-1 flex items-end gap-3">
            <div><span className="text-3xl font-semibold text-sky-300">{a.avgLatencySec}s</span><span className="ml-1 text-xs text-neutral-500">Sutradhaar</span></div>
            <div className="text-neutral-600">vs</div>
            <div><span className="text-2xl font-semibold text-neutral-400">{Math.round(a.traditionalSearchSec / 60)} min</span><span className="ml-1 text-xs text-neutral-500">traditional search</span></div>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-800">
            <div className="h-full bg-sky-500" style={{ width: `${Math.max(2, (a.avgLatencySec / a.traditionalSearchSec) * 100)}%` }} />
          </div>
        </div>
        <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="text-3xl font-bold text-emerald-300">~{speedup}×</div>
          <div className="text-[11px] text-neutral-400">faster to answer</div>
          <div className="mt-1 text-[11px] text-neutral-500">${a.costUSD.toFixed(2)} compute</div>
        </div>
      </div>

      {/* by category */}
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Accuracy by category</h2>
      <div className="mb-5 space-y-2">
        {Object.entries(a.byCategory).map(([cat, v]) => (
          <div key={cat} className="flex items-center gap-3">
            <div className="w-32 shrink-0 text-xs text-neutral-300">{CAT_LABEL[cat] ?? cat}</div>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-neutral-800">
              <div className="h-full rounded-full bg-emerald-500/80" style={{ width: `${v.accuracy * 100}%` }} />
            </div>
            <div className="w-16 shrink-0 text-right text-xs text-neutral-400">{pct(v.accuracy)} <span className="text-neutral-600">({v.n})</span></div>
          </div>
        ))}
      </div>

      {/* per-question */}
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Per-question results</h2>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-neutral-900 text-neutral-400">
            <tr>
              <th className="p-2 font-medium">Q</th>
              <th className="p-2 font-medium">Category</th>
              <th className="p-2 font-medium">Score</th>
              <th className="p-2 font-medium">Cite P/R</th>
              <th className="p-2 font-medium">Time</th>
              <th className="p-2 font-medium">Conf.</th>
            </tr>
          </thead>
          <tbody>
            {data.results.map((r) => (
              <tr key={r.id} className="border-t border-neutral-800/70 align-top">
                <td className="p-2 font-mono text-neutral-300">
                  {r.id}{r.requiresGraph && <span className="ml-1 text-emerald-400" title="needs graph">⬡</span>}
                  {r.note && <div className="mt-0.5 max-w-[12rem] text-[10px] font-sans text-amber-400/80">{r.note}</div>}
                </td>
                <td className="p-2 text-neutral-400">{CAT_LABEL[r.category] ?? r.category}</td>
                <td className="p-2">
                  <span className={`rounded px-1.5 py-0.5 font-medium ${r.score >= 0.9 ? "bg-emerald-500/20 text-emerald-300" : r.score >= 0.7 ? "bg-amber-500/20 text-amber-300" : "bg-red-500/20 text-red-300"}`}>
                    {Math.round(r.score * 100)}
                  </span>
                </td>
                <td className="p-2 text-neutral-400">{Math.round(r.citationPrecision * 100)}/{Math.round(r.citationRecall * 100)}</td>
                <td className="p-2 text-neutral-400">{(r.latencyMs / 1000).toFixed(1)}s</td>
                <td className="p-2 text-neutral-400">{Math.round(r.confidence * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-[11px] text-neutral-600">{data.meta.note}</p>
    </div>
  );
}
