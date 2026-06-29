"use client";

import { useRef, useState } from "react";
import Link from "next/link";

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
           className="mx-0.5 inline-flex items-center rounded bg-sky-500/15 px-1.5 text-[0.72em] font-medium text-sky-300 ring-1 ring-sky-500/30 align-baseline hover:bg-sky-500/25">
          {m[1]}
        </Link>
      );
    }
    return <span key={i}>{p}</span>;
  });
}

export default function Home() {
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
          const ev = JSON.parse(line) as CopilotEvent;
          if (ev.type === "status") patchLast((a) => ({ ...a, status: ev.message }));
          else if (ev.type === "sources") patchLast((a) => ({ ...a, sources: ev.sources }));
          else if (ev.type === "reasoning") patchLast((a) => ({ ...a, reasoning: a.reasoning + ev.text }));
          else if (ev.type === "delta") patchLast((a) => ({ ...a, answer: a.answer + ev.text }));
          else if (ev.type === "final")
            patchLast((a) => ({ ...a, confidence: ev.confidence, sufficient: ev.sufficient, intent: ev.intent, tags: ev.tags, graphFacts: ev.graphFacts, status: "", done: true }));
          else if (ev.type === "error") patchLast((a) => ({ ...a, error: ev.message, status: "", done: true }));
          scroller.current?.scrollTo({ top: 1e9 });
        }
      }
    } catch (e) {
      patchLast((a) => ({ ...a, error: (e as Error).message, status: "", done: true }));
    } finally {
      setBusy(false);
      patchLast((a) => ({ ...a, done: true }));
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col">
      {/* header */}
      <header className="shrink-0 border-b border-neutral-800 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold tracking-tight text-neutral-100">Field Copilot</span>
          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/30">
            GraphRAG · cited · safety-grade
          </span>
        </div>
        <p className="text-xs text-neutral-400">The institutional memory that never retires — ask across every drawing, work order, inspection and reg.</p>
      </header>

      {/* thread */}
      <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="mt-6">
            <p className="mb-2 text-sm text-neutral-400">Try asking:</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {EXAMPLES.map((e) => (
                <button key={e} onClick={() => ask(e)}
                  className="rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-left text-sm text-neutral-200 hover:border-sky-600 hover:bg-neutral-800/60">
                  {e}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-sky-600 px-3.5 py-2 text-sm text-white">{m.text}</div>
            </div>
          ) : (
            <AssistantBubble key={i} a={m} />
          ),
        )}
      </div>

      {/* input */}
      <div className="shrink-0 border-t border-neutral-800 bg-neutral-950 p-3">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(input);
              }
            }}
            rows={1}
            placeholder="Ask about equipment, failures, procedures, compliance…"
            className="max-h-32 flex-1 resize-none rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-sm outline-none placeholder:text-neutral-500 focus:border-sky-600"
          />
          <button
            onClick={() => ask(input)}
            disabled={busy || !input.trim()}
            className="rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40"
          >
            {busy ? "…" : "Ask"}
          </button>
        </div>
      </div>
    </div>
  );
}

function AssistantBubble({ a }: { a: Assistant }) {
  const c = conf(a.confidence, a.sufficient);
  const [showReasoning, setShowReasoning] = useState(false);
  return (
    <div className="flex justify-start">
      <div className="w-full max-w-[92%] rounded-2xl rounded-bl-sm border border-neutral-800 bg-neutral-900 px-4 py-3">
        {/* status while streaming */}
        {!a.done && a.status && (
          <div className="mb-2 flex items-center gap-2 text-xs text-sky-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
            {a.status}
          </div>
        )}

        {/* reasoning (summarised thinking) */}
        {a.reasoning && (
          <div className="mb-2">
            <button onClick={() => setShowReasoning((s) => !s)} className="text-[11px] text-neutral-500 hover:text-neutral-300">
              {showReasoning ? "▾ hide reasoning" : "▸ show reasoning"}
            </button>
            {showReasoning && (
              <pre className="mt-1 whitespace-pre-wrap border-l-2 border-neutral-700 pl-2 text-[11px] leading-relaxed text-neutral-500">{a.reasoning}</pre>
            )}
          </div>
        )}

        {/* answer */}
        {a.error ? (
          <p className="text-sm text-red-300">⚠ {a.error}</p>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-100">
            {renderAnswer(a.answer, a.tags[0])}
            {!a.done && <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-neutral-400 align-middle" />}
          </p>
        )}

        {/* footer: confidence + sources */}
        {(a.confidence !== null || a.sources.length > 0) && (
          <div className="mt-3 border-t border-neutral-800 pt-2">
            {a.confidence !== null && (
              <div className="mb-2 flex items-center gap-2">
                <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${c.cls}`}>Confidence: {c.label}</span>
                {a.intent && <span className="text-[11px] text-neutral-500">intent: {a.intent}</span>}
              </div>
            )}
            {a.sources.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {a.sources.map((s) => (
                  <Link key={s.docId} id={`src-${s.docId}`}
                    href={`/doc/${s.docId}${a.tags[0] ? `?tag=${encodeURIComponent(a.tags[0])}` : ""}`}
                    title={`Open ${s.title}`}
                    className="inline-flex items-center gap-1 rounded border border-neutral-700 bg-neutral-800/60 px-2 py-0.5 text-[11px] text-neutral-300 hover:border-sky-600 hover:bg-neutral-800">
                    <span className="font-medium text-neutral-100">{s.docId}</span>
                    <span className="text-neutral-500">{s.docType}</span>
                    {s.viaGraph && <span className="text-emerald-400" title="linked via knowledge graph">⬡</span>}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
