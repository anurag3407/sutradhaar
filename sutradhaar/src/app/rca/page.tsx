"use client";

/**
 * RCA workspace — pick equipment, get a connected-the-dots root-cause analysis.
 * Left: a deterministic failure timeline from the corpus (renders instantly,
 * works offline). Right: the streaming, cited RCA from the agent.
 */
import { useState } from "react";
import Link from "next/link";
import { renderMarkdown } from "@/lib/markdown";

interface TimelineEvent { docId: string; docType: string; title: string; date: string; summary: string }
interface RCASource { docId: string; title: string; docType: string; viaGraph: boolean }
type RCAEvent =
  | { type: "status"; message: string }
  | { type: "timeline"; events: TimelineEvent[] }
  | { type: "sources"; sources: RCASource[] }
  | { type: "reasoning"; text: string }
  | { type: "delta"; text: string }
  | { type: "final"; confidence: number; sufficient: boolean; tag: string; source: "live" | "demo" }
  | { type: "error"; message: string };

const HERO = ["P-101A", "V-201", "C-301", "TK-402", "K-501"];
const DOC_COLOR: Record<string, string> = {
  incident: "#f87171", work_order: "#38bdf8", inspection: "#34d399",
  pid: "#a78bfa", sop: "#fbbf24", manual: "#22d3ee", regulation: "#f472b6",
};

function citeLinkify(html: string, tag: string): string {
  const suffix = tag ? `?tag=${encodeURIComponent(tag)}` : "";
  return html.replace(/\[([A-Za-z][A-Za-z0-9\-_.]*)\]/g,
    `<a class="cite" href="/doc/$1${suffix}">[$1]</a>`);
}

export default function RCAPage() {
  const [tag, setTag] = useState("P-101A");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [sources, setSources] = useState<RCASource[]>([]);
  const [reasoning, setReasoning] = useState("");
  const [report, setReport] = useState("");
  const [showReasoning, setShowReasoning] = useState(false);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [sufficient, setSufficient] = useState(true);
  const [src, setSrc] = useState<"live" | "demo" | null>(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState("");

  async function run(t: string) {
    const q = t.trim().toUpperCase();
    if (!q || busy) return;
    setBusy(true); setActive(q);
    setStatus("Starting…"); setTimeline([]); setSources([]); setReasoning(""); setReport("");
    setConfidence(null); setSufficient(true); setSrc(null); setError("");
    try {
      const res = await fetch("/api/rca", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tag: q }) });
      if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as RCAEvent;
          if (ev.type === "status") setStatus(ev.message);
          else if (ev.type === "timeline") setTimeline(ev.events);
          else if (ev.type === "sources") setSources(ev.sources);
          else if (ev.type === "reasoning") setReasoning((r) => r + ev.text);
          else if (ev.type === "delta") setReport((r) => r + ev.text);
          else if (ev.type === "final") { setConfidence(ev.confidence); setSufficient(ev.sufficient); setSrc(ev.source); setStatus(""); }
          else if (ev.type === "error") { setError(ev.message); setStatus(""); }
        }
      }
    } catch (e) {
      setError((e as Error).message); setStatus("");
    } finally {
      setBusy(false);
    }
  }

  const pct = confidence === null ? null : Math.round(confidence * 100);

  return (
    <div className="mx-auto max-w-5xl px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href="/copilot" className="text-neutral-400 hover:text-neutral-100">← Copilot</Link>
        <span className="font-semibold tracking-tight">RCA Agent</span>
        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/30">Maintenance Intelligence</span>
        {src && <span className={`rounded px-1.5 py-0.5 text-[10px] ${src === "live" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{src}</span>}
      </div>
      <p className="mb-3 text-sm text-neutral-400">Fuse an asset&apos;s full history — near-misses, work orders, inspections, OEM limits — into one root cause no single team member would connect.</p>

      {/* equipment selector */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {HERO.map((h) => (
          <button key={h} onClick={() => run(h)} disabled={busy}
            className={`rounded-lg border px-2.5 py-1 text-sm font-medium disabled:opacity-50 ${active === h ? "border-sky-500 bg-sky-600/20 text-sky-200" : "border-neutral-800 bg-neutral-900 text-neutral-200 hover:border-sky-700"}`}>
            {h}
          </button>
        ))}
        <input value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run(tag)}
          className="w-28 rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-sm outline-none focus:border-sky-600" placeholder="tag" />
        <button onClick={() => run(tag)} disabled={busy} className="rounded-lg bg-sky-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-40">
          {busy ? "Analysing…" : "Run RCA"}
        </button>
      </div>

      <div className="grid gap-5 md:grid-cols-[300px_1fr]">
        {/* timeline */}
        <div>
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">Failure timeline</h2>
          {timeline.length === 0 ? (
            <p className="text-xs text-neutral-600">{busy ? "Building…" : "Run an analysis to see the history."}</p>
          ) : (
            <ol className="relative ml-2 border-l border-neutral-800">
              {timeline.map((e) => (
                <li key={e.docId} className="mb-4 ml-4">
                  <span className="absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full" style={{ background: DOC_COLOR[e.docType] ?? "#94a3b8" }} />
                  <div className="text-[11px] font-medium text-neutral-400">{e.date}</div>
                  <Link href={`/doc/${e.docId}?tag=${encodeURIComponent(active)}`} className="text-sm font-medium text-neutral-100 hover:text-sky-300">{e.docId}</Link>
                  <span className="ml-1 text-[10px] uppercase text-neutral-600">{e.docType.replace("_", " ")}</span>
                  <p className="mt-0.5 text-xs leading-snug text-neutral-400">{e.summary}</p>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* report */}
        <div>
          {status && <div className="mb-2 flex items-center gap-2 text-xs text-sky-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />{status}</div>}

          {confidence !== null && (
            <div className="mb-3 flex items-center gap-2">
              <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${!sufficient ? "bg-red-500/20 text-red-300 ring-1 ring-red-500/40" : confidence >= 0.75 ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40" : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"}`}>
                {!sufficient ? "Insufficient evidence" : `Confidence ${pct}%`}
              </span>
              {sources.length > 0 && <span className="text-[11px] text-neutral-500">{sources.length} sources</span>}
            </div>
          )}

          {reasoning && (
            <div className="mb-3">
              <button onClick={() => setShowReasoning((s) => !s)} className="text-[11px] text-neutral-500 hover:text-neutral-300">{showReasoning ? "▾ hide reasoning" : "▸ show reasoning"}</button>
              {showReasoning && <pre className="mt-1 whitespace-pre-wrap border-l-2 border-neutral-700 pl-2 text-[11px] leading-relaxed text-neutral-500">{reasoning}</pre>}
            </div>
          )}

          {error ? (
            <p className="text-sm text-red-300">⚠ {error}{error.toLowerCase().includes("api") || error.toLowerCase().includes("key") ? " — the RCA narrative needs an Anthropic key; the timeline above is generated offline." : ""}</p>
          ) : report ? (
            <article className="doc-prose rounded-xl border border-neutral-800 bg-neutral-900/40 p-5" dangerouslySetInnerHTML={{ __html: citeLinkify(renderMarkdown(report), active) }} />
          ) : (
            !busy && <p className="text-sm text-neutral-600">Select equipment to generate a root-cause analysis.</p>
          )}

          {sources.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {sources.map((s) => (
                <Link key={s.docId} href={`/doc/${s.docId}?tag=${encodeURIComponent(active)}`} className="inline-flex items-center gap-1 rounded border border-neutral-700 bg-neutral-800/60 px-2 py-0.5 text-[11px] text-neutral-300 hover:border-sky-600">
                  <span className="font-medium text-neutral-100">{s.docId}</span>
                  {s.viaGraph && <span className="text-emerald-400" title="via knowledge graph">⬡</span>}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
