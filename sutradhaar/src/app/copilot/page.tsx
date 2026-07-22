"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, Send, ShieldCheck, FileText, CheckCircle2, AlertTriangle, HelpCircle } from "lucide-react";

/* ── event + message types (mirror CopilotEvent from the server) ───────────── */
type Source = { docId: string; title: string; docType: string; similarity: number; viaGraph: boolean };
type CopilotEvent =
  | { type: "status"; message: string }
  | { type: "sources"; sources: Source[] }
  | { type: "reasoning"; text: string }
  | { type: "delta"; text: string }
  | { type: "citations"; citations: { docId: string; quote: string }[] }
  | { type: "final"; confidence: number; sufficient: boolean; intent: string; tags: string[]; graphFacts: string[] }
  | { type: "error"; message: string };

type Assistant = {
  role: "assistant";
  status: string;
  reasoning: string;
  answer: string;
  sources: Source[];
  graphFacts: string[];
  confidence: number | null;
  sufficient: boolean;
  intent: string;
  tags: string[];
  error: string;
  done: boolean;
};
type Msg = { role: "user"; text: string } | Assistant;

const EXAMPLES = [
  "Why does P-101A keep tripping? Is there a recurring failure pattern?",
  "When is V-201's next PSV test due, and is it compliant?",
  "What should I check first if P-101A trips during a tank changeover?",
  "What is the vibration trip set point for the LPG compressor K-501?",
];

function emptyAssistant(): Assistant {
  return {
    role: "assistant", status: "", reasoning: "", answer: "", sources: [], graphFacts: [],
    confidence: null, sufficient: true, intent: "", tags: [], error: "", done: false,
  };
}

/* confidence → label + colour */
function conf(c: number | null, sufficient: boolean) {
  if (c === null) return { label: "—", cls: "bg-neutral-700 text-neutral-200" };
  if (!sufficient) return { label: "Insufficient evidence", cls: "bg-red-500/20 text-red-300 ring-1 ring-red-500/40" };
  const pct = Math.round(c * 100);
  if (c >= 0.75) return { label: `High · ${pct}%`, cls: "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40" };
  if (c >= 0.45) return { label: `Medium · ${pct}%`, cls: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40" };
  return { label: `Low · ${pct}%`, cls: "bg-red-500/20 text-red-300 ring-1 ring-red-500/40" };
}

/* linkify [DOC-ID] citations inside the answer text → open the citation viewer */
function renderAnswer(text: string, focusTag?: string) {
  const suffix = focusTag ? `?tag=${encodeURIComponent(focusTag)}` : "";
  const parts = text.split(/(\[[A-Za-z0-9][A-Za-z0-9\-_.]*\])/g);
  return parts.map((p, i) => {
    const m = p.match(/^\[([A-Za-z0-9][A-Za-z0-9\-_.]*)\]$/);
    if (m) {
      return (
        <Link key={i} href={`/doc/${m[1]}${suffix}`} title={`Open ${m[1]}`}
           className="mx-0.5 inline-flex items-center rounded bg-sky-500/15 px-1.5 text-[0.72em] font-medium text-sky-300 ring-1 ring-sky-500/30 align-baseline hover:bg-sky-500/25 transition-colors">
          {m[1]}
        </Link>
      );
    }
    return <span key={i}>{p}</span>;
  });
}

export default function CopilotPage() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  function patchLast(patch: (a: Assistant) => Assistant) {
    setMessages((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i >= 0; i--) {
        if (next[i].role === "assistant") {
          next[i] = patch(next[i] as Assistant);
          break;
        }
      }
      return next;
    });
  }

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    setMessages((p) => [...p, { role: "user", text: q }, emptyAssistant()]);
    queueMicrotask(() => scroller.current?.scrollTo({ top: 1e9, behavior: "smooth" }));

    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      if (!res.ok || !res.body) {
        patchLast((a) => ({ ...a, error: `HTTP ${res.status}: ${res.statusText}`, done: true }));
        setBusy(false);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (!json) continue;
          try {
            const ev: CopilotEvent = JSON.parse(json);
            if (ev.type === "status") {
              patchLast((a) => ({ ...a, status: ev.message }));
            } else if (ev.type === "sources") {
              patchLast((a) => ({ ...a, sources: ev.sources }));
            } else if (ev.type === "reasoning") {
              patchLast((a) => ({ ...a, reasoning: (a.reasoning ?? "") + ev.text }));
            } else if (ev.type === "delta") {
              patchLast((a) => ({ ...a, answer: a.answer + ev.text }));
            } else if (ev.type === "final") {
              patchLast((a) => ({
                ...a,
                confidence: ev.confidence,
                sufficient: ev.sufficient,
                intent: ev.intent,
                tags: ev.tags,
                graphFacts: ev.graphFacts ?? [],
                done: true,
              }));
            } else if (ev.type === "error") {
              patchLast((a) => ({ ...a, error: ev.message, done: true }));
            }
          } catch {
            /* parse error ignored */
          }
        }
      }
    } catch (err: any) {
      patchLast((a) => ({ ...a, error: err?.message ?? "Network error", done: true }));
    } finally {
      patchLast((a) => ({ ...a, done: true }));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col p-3 md:p-6">
      {/* Top Header info */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 backdrop-blur">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/" className="inline-flex items-center gap-1 text-xs font-medium text-neutral-400 hover:text-neutral-200">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Overview
            </Link>
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-neutral-100 md:text-2xl">
            Field Copilot <span className="text-xs font-normal text-sky-400 font-mono">GraphRAG + Citations</span>
          </h1>
          <p className="text-xs text-neutral-400">
            Ask any question about plant equipment, P&IDs, incidents, regulations, or SOPs. Every answer carries explicit citations & confidence rating.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/graph"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800/80 px-3 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-400" />
            Explore Graph
          </Link>
          <Link
            href="/rca"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800/80 px-3 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-700"
          >
            RCA Agent
          </Link>
        </div>
      </div>

      {/* Main chat window */}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-950 p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/10 text-sky-400 mb-4 shadow-[0_0_30px_rgba(56,189,248,0.15)]">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-semibold text-neutral-100">Sutradhaar Field Copilot Ready</h2>
            <p className="mt-1 max-w-md text-xs text-neutral-400">
              Query 21 interlinked documents from Meghana Petrochemicals CDU-1. Hybrid GraphRAG automatically traverses Neo4j entity relationships and vector search embeddings.
            </p>
            <div className="mt-6 w-full max-w-xl text-left">
              <div className="mb-2 text-[11px] font-mono uppercase tracking-wider text-neutral-500">Sample Industrial Questions</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {EXAMPLES.map((ex, i) => (
                  <button
                    key={i}
                    onClick={() => ask(ex)}
                    className="flex flex-col rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 text-left transition-all hover:border-sky-500/40 hover:bg-neutral-900 group"
                  >
                    <span className="text-xs text-neutral-200 group-hover:text-sky-300 transition-colors">{ex}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((m, idx) => {
            if (m.role === "user") {
              return (
                <div key={idx} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-sky-600/20 px-4 py-2.5 text-sm text-neutral-100 border border-sky-500/30">
                    {m.text}
                  </div>
                </div>
              );
            }

            const c = conf(m.confidence, m.sufficient);

            return (
              <div key={idx} className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-4 space-y-3">
                {/* Meta status header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800/80 pb-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-neutral-300">Sutradhaar Copilot</span>
                    {m.status && !m.done && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-400 font-mono animate-pulse">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-400"></span>
                        {m.status}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {m.tags && m.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {m.tags.map((t) => (
                          <Link
                            key={t}
                            href={`/graph?focus=${encodeURIComponent(t)}`}
                            className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-mono text-neutral-300 hover:bg-neutral-700"
                          >
                            #{t}
                          </Link>
                        ))}
                      </div>
                    )}
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.cls}`}>{c.label}</span>
                  </div>
                </div>

                {/* Sources list */}
                {m.sources && m.sources.length > 0 && (
                  <div className="rounded-xl border border-neutral-800/60 bg-neutral-950/50 p-2.5">
                    <div className="mb-1.5 text-[10px] font-mono uppercase tracking-wider text-neutral-400">Retrieved Sources ({m.sources.length})</div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.sources.map((s) => (
                        <Link
                          key={s.docId}
                          href={`/doc/${s.docId}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-800 bg-neutral-900 px-2 py-1 text-[11px] text-neutral-300 hover:border-sky-500/40 hover:text-sky-300 transition-colors"
                        >
                          <FileText className="h-3 w-3 text-sky-400" />
                          <span className="font-mono font-medium">{s.docId}</span>
                          <span className="text-[10px] text-neutral-400">({s.docType})</span>
                          {s.viaGraph && <span className="rounded bg-emerald-500/20 px-1 text-[9px] text-emerald-300">Graph</span>}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Graph Facts */}
                {m.graphFacts && m.graphFacts.length > 0 && (
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/10 p-2.5 text-xs text-emerald-200">
                    <div className="mb-1 text-[10px] font-mono uppercase tracking-wider text-emerald-400">Knowledge Graph Edges Traversed</div>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px] font-mono">
                      {m.graphFacts.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Answer text */}
                {m.answer ? (
                  <div className="prose prose-invert max-w-none text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap">
                    {renderAnswer(m.answer, m.tags?.[0])}
                  </div>
                ) : !m.error ? (
                  <div className="text-xs text-neutral-500 italic">Synthesizing evidence...</div>
                ) : null}

                {/* Error message */}
                {m.error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{m.error}</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="mt-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Sutradhaar Field Copilot about plant equipment, SOPs, trip history..."
          disabled={busy}
          className="min-w-0 flex-1 rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 text-sm text-neutral-100 placeholder-neutral-500 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-neutral-950 transition-all hover:bg-sky-400 disabled:opacity-50 disabled:hover:bg-sky-500 shadow-[0_0_20px_rgba(56,189,248,0.2)] shrink-0"
        >
          <span>Ask</span>
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
