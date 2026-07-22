"use client";

/**
 * Lessons-Learned & Failure Intelligence — detects systemic patterns across the
 * incident history and writes proactive warnings to push to the field. The
 * patterns render instantly (deterministic); the agent writes the brief on scan.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { renderMarkdown } from "@/lib/markdown";

interface PatternEvent { docId: string; docType: string; date: string }
interface SystemicPattern {
  tag: string; title: string; count: number; span: string;
  events: PatternEvent[]; severity: "high" | "medium"; insight: string;
  openAction?: { title: string; openSince?: string };
}
interface LSource { docId: string; title: string; docType: string }
type LEvent =
  | { type: "status"; message: string }
  | { type: "patterns"; patterns: SystemicPattern[] }
  | { type: "sources"; sources: LSource[] }
  | { type: "reasoning"; text: string }
  | { type: "delta"; text: string }
  | { type: "final"; source: "live" | "demo" }
  | { type: "error"; message: string };

function citeLinkify(html: string): string {
  return html.replace(/\[([A-Za-z][A-Za-z0-9\-_.]*)\]/g, `<a class="cite" href="/doc/$1">[$1]</a>`);
}

export default function LessonsPage() {
  const [patterns, setPatterns] = useState<SystemicPattern[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [sources, setSources] = useState<LSource[]>([]);
  const [brief, setBrief] = useState("");
  const [error, setError] = useState("");
  const [ran, setRan] = useState(false);

  useEffect(() => {
    fetch("/api/patterns").then((r) => r.json()).then((d) => setPatterns(d.patterns ?? [])).catch(() => {});
  }, []);

  async function runScan() {
    if (busy) return;
    setBusy(true); setRan(true); setStatus("Starting…"); setBrief(""); setSources([]); setError("");
    try {
      const res = await fetch("/api/lessons");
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
          const ev = JSON.parse(line) as LEvent;
          if (ev.type === "status") setStatus(ev.message);
          else if (ev.type === "patterns") setPatterns(ev.patterns);
          else if (ev.type === "sources") setSources(ev.sources);
          else if (ev.type === "delta") setBrief((b) => b + ev.text);
          else if (ev.type === "final") setStatus("");
          else if (ev.type === "error") { setError(ev.message); setStatus(""); }
        }
      }
    } catch (e) {
      setError((e as Error).message); setStatus("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href="/copilot" className="text-neutral-400 hover:text-neutral-100">← Copilot</Link>
        <span className="font-semibold tracking-tight">Lessons Learned</span>
        <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-medium text-orange-300 ring-1 ring-orange-500/30">Failure Intelligence</span>
        <button onClick={runScan} disabled={busy} className="ml-auto rounded-lg bg-orange-600 px-3 py-1 text-sm font-medium text-white hover:bg-orange-500 disabled:opacity-40">
          {busy ? "Scanning…" : "Run proactive scan"}
        </button>
      </div>
      <p className="mb-4 text-sm text-neutral-400">
        Mines incident, near-miss and work-order history for systemic patterns invisible to any single review — then pushes proactive warnings before conditions recur.
        <span className="text-neutral-600"> Runs as a scheduled job (Vercel Cron / Inngest); shown on-demand here.</span>
      </p>

      {status && <div className="mb-3 flex items-center gap-2 text-xs text-orange-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-400" />{status}</div>}

      {/* detected patterns */}
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Detected patterns</h2>
      <div className="mb-6 space-y-3">
        {patterns.length === 0 && <p className="text-xs text-neutral-600">No recurring patterns detected.</p>}
        {patterns.map((p) => (
          <div key={p.tag} className={`rounded-xl border bg-neutral-900 p-4 ${p.severity === "high" ? "border-red-500/40" : "border-amber-500/30"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${p.severity === "high" ? "bg-red-500/20 text-red-300" : "bg-amber-500/20 text-amber-300"}`}>
                {p.severity === "high" ? "⚠ High" : "Watch"}
              </span>
              <span className="font-medium text-neutral-100">{p.title}</span>
              <span className="ml-auto text-[11px] text-neutral-500">{p.count} events · {p.span}</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-neutral-300">{p.insight}</p>
            {p.openAction && (
              <p className="mt-1.5 text-xs text-orange-300/90">↳ Unclosed action: {p.openAction.title}{p.openAction.openSince ? ` (open since ${p.openAction.openSince})` : ""}</p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.events.map((e) => (
                <Link key={e.docId} href={`/doc/${e.docId}?tag=${encodeURIComponent(p.tag)}`} className="rounded border border-neutral-700 bg-neutral-800/60 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:border-orange-500">
                  {e.date} · {e.docId}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* agent brief */}
      {(ran || brief || error) && (
        <>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Lessons-learned brief</h2>
          {error ? (
            <p className="text-sm text-red-300">⚠ {error}{/api|key/i.test(error) ? " — the brief needs an Anthropic key; the detected patterns above are generated offline." : ""}</p>
          ) : brief ? (
            <article className="doc-prose rounded-xl border border-neutral-800 bg-neutral-900/40 p-5" dangerouslySetInnerHTML={{ __html: citeLinkify(renderMarkdown(brief)) }} />
          ) : (
            busy && <p className="text-sm text-neutral-500">Synthesising…</p>
          )}
          {sources.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {sources.map((s) => (
                <Link key={s.docId} href={`/doc/${s.docId}`} className="inline-flex items-center gap-1 rounded border border-neutral-700 bg-neutral-800/60 px-2 py-0.5 text-[11px] text-neutral-300 hover:border-orange-500">
                  <span className="font-medium text-neutral-100">{s.docId}</span>
                  <span className="text-neutral-500">{s.docType}</span>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
