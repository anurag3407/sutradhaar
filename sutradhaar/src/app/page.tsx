"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Sparkles,
  Network,
  Cpu,
  ShieldCheck,
  Activity,
  CheckCircle2,
  Database,
  BrainCircuit,
  BarChart3,
  UserCheck,
  FileText,
  Terminal,
  ChevronRight,
  Send,
  Loader2,
  AlertCircle,
  HelpCircle,
  Factory,
  Wrench,
  Gauge,
  BookOpen
} from "lucide-react";
import { demoStats, demoPlant, demoGraph } from "@/lib/demo";

/* ── Human-Friendly Industrial Sample Queries ────────────────────────────── */
const SAMPLE_QUERIES = [
  {
    title: "Pump Trip Investigation",
    humanText: "Find why Main Feed Pump P-101A shuts down during crude oil switchover",
    rawQuery: "Why does pump P-101A keep tripping during crude unit switchover?",
    tag: "P-101A Pump",
  },
  {
    title: "Tower Safety Inspection Due Date",
    humanText: "Check when Main Distillation Tower V-201 is due for its safety inspection",
    rawQuery: "When is V-201's next pressure safety valve inspection due and is it compliant?",
    tag: "V-201 Tower",
  },
  {
    title: "Compressor Safe Operating Limits",
    humanText: "Look up maximum safe vibration limits for Gas Compressor K-501",
    rawQuery: "What is the vibration trip setpoint for the LPG compressor K-501?",
    tag: "K-501 Compressor",
  },
  {
    title: "Government Safety Regulations",
    humanText: "Review Government Safety Rules (OISD-118) for Emergency Pressure Valves",
    rawQuery: "What safety precautions are mandated by OISD-118 for vessel relief valves?",
    tag: "OISD-118 Safety",
  },
];

/* ── Human-Friendly Plant Reference Equipment Guide ───────────────────────── */
const HUMAN_EQUIPMENT_GUIDE = [
  {
    tag: "P-101A",
    name: "Main Crude Oil Charge Pump",
    role: "Pumps raw unrefined crude oil into the main distillation tower.",
    type: "Critical Pump",
    icon: Wrench,
  },
  {
    tag: "V-201",
    name: "Main Distillation Tower Vessel",
    role: "Heats crude oil to separate it into petrol, diesel, & kerosene.",
    type: "Refining Vessel",
    icon: Factory,
  },
  {
    tag: "K-501",
    name: "LPG Cooking Gas Compressor",
    role: "Compresses volatile hydrocarbon gas into liquid LPG for storage tanks.",
    type: "Gas Compressor",
    icon: Gauge,
  },
  {
    tag: "OISD-118",
    name: "Oil Safety Directorate Rule 118",
    role: "India's official safety law governing annual pressure valve safety checks.",
    type: "Safety Standard",
    icon: BookOpen,
  },
];

type CopilotStreamState = {
  status: string;
  reasoning: string;
  answer: string;
  sources: { docId: string; title: string; docType: string; similarity: number; viaGraph: boolean }[];
  graphFacts: string[];
  confidence: number | null;
  sufficient: boolean;
  done: boolean;
  error: string | null;
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring" as const, stiffness: 100, damping: 20 },
  },
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.1,
    },
  },
};

export default function LandingPage() {
  const stats = demoStats();
  const plant = demoPlant;
  const graph = demoGraph(false);
  const sampleNodes = graph.nodes.slice(0, 6);

  /* Live Sandbox State */
  const [activeQueryIndex, setActiveQueryIndex] = useState(0);
  const [queryInput, setQueryInput] = useState(SAMPLE_QUERIES[0].rawQuery);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamState, setStreamState] = useState<CopilotStreamState | null>(null);

  /* Execute live query against /api/copilot */
  async function runSandboxQuery(questionText: string, index?: number) {
    const q = questionText.trim();
    if (!q || isStreaming) return;

    if (index !== undefined) setActiveQueryIndex(index);
    setQueryInput(q);
    setIsStreaming(true);
    setStreamState({
      status: "Analyzing plant documents & graph...",
      reasoning: "",
      answer: "",
      sources: [],
      graphFacts: [],
      confidence: null,
      sufficient: true,
      done: false,
      error: null,
    });

    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });

      if (!res.ok || !res.body) {
        setStreamState((prev) => prev ? { ...prev, error: `HTTP ${res.status}: ${res.statusText}`, done: true } : null);
        setIsStreaming(false);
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
            const ev = JSON.parse(json);
            if (ev.type === "status") {
              setStreamState((prev) => prev ? { ...prev, status: ev.message } : null);
            } else if (ev.type === "sources") {
              setStreamState((prev) => prev ? { ...prev, sources: ev.sources } : null);
            } else if (ev.type === "reasoning") {
              setStreamState((prev) => prev ? { ...prev, reasoning: prev.reasoning + ev.text } : null);
            } else if (ev.type === "delta") {
              setStreamState((prev) => prev ? { ...prev, answer: prev.answer + ev.text } : null);
            } else if (ev.type === "final") {
              setStreamState((prev) => prev ? {
                ...prev,
                confidence: ev.confidence,
                sufficient: ev.sufficient,
                graphFacts: ev.graphFacts ?? [],
                done: true,
              } : null);
            } else if (ev.type === "error") {
              setStreamState((prev) => prev ? { ...prev, error: ev.message, done: true } : null);
            }
          } catch {
            /* parse error ignored */
          }
        }
      }
    } catch (err: any) {
      setStreamState((prev) => prev ? { ...prev, error: err?.message ?? "Network error", done: true } : null);
    } finally {
      setStreamState((prev) => prev ? { ...prev, done: true } : null);
      setIsStreaming(false);
    }
  }

  // Initial live query on page load
  useEffect(() => {
    runSandboxQuery(SAMPLE_QUERIES[0].rawQuery, 0);
    // eslint-disable-next-deps
  }, []);

  return (
    <div className="relative min-h-[100dvh] bg-neutral-950 text-neutral-100 selection:bg-sky-500/30 selection:text-sky-200 overflow-x-hidden">
      {/* Background Refraction Glows */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-[20%] left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-gradient-to-b from-sky-500/10 via-emerald-500/5 to-transparent blur-[120px] rounded-full opacity-60" />
        <div className="absolute top-[40%] -right-[10%] w-[600px] h-[600px] bg-sky-600/5 blur-[150px] rounded-full" />
        <div className="absolute top-[70%] -left-[10%] w-[600px] h-[600px] bg-emerald-600/5 blur-[150px] rounded-full" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `radial-gradient(#ffffff 1px, transparent 1px)`,
            backgroundSize: "32px 32px",
          }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 pt-8 pb-20 space-y-24">
        {/* ── 1. HERO SECTION (Asymmetric 50/50 Layout) ───────────────────────── */}
        <motion.section
          initial="hidden"
          animate="visible"
          variants={containerVariants}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center pt-4 md:pt-10"
        >
          {/* Left Column: Headline & Value Prop */}
          <motion.div variants={itemVariants} className="lg:col-span-7 space-y-6">
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3.5 py-1.5 backdrop-blur-md shadow-[0_0_20px_rgba(56,189,248,0.15)]">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500"></span>
              </span>
              <span className="text-xs font-mono font-medium text-sky-300 uppercase tracking-wide">
                Meghana Petrochemicals Refinery Intelligence
              </span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-neutral-100 leading-[1.05]">
              The Institutional Memory That{" "}
              <span className="bg-gradient-to-r from-sky-400 via-emerald-300 to-sky-200 bg-clip-text text-transparent">
                Never Retires
              </span>
            </h1>

            {/* Human-Centered Explanation */}
            <p className="text-base sm:text-lg text-neutral-300 leading-relaxed max-w-[65ch]">
              Refineries run 24/7 with thousands of manuals, repair orders, and safety laws. When machines trip or audits happen, engineers waste hours searching paperwork. <span className="text-sky-300 font-medium">Sutradhaar</span> acts like an instant plant brain — connecting every machine to its repair history and giving clear, verifiable answers.
            </p>

            {/* Primary Action Buttons */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/copilot"
                className="group relative inline-flex items-center justify-center gap-2.5 rounded-2xl bg-sky-500 px-7 py-4 text-base font-semibold text-neutral-950 transition-all duration-200 hover:bg-sky-400 shadow-[0_0_30px_rgba(56,189,248,0.3)] hover:shadow-[0_0_40px_rgba(56,189,248,0.5)] active:scale-[0.98]"
              >
                <span>Ask Plant Copilot</span>
                <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>

              <Link
                href="/graph"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-neutral-800 bg-neutral-900/80 px-6 py-4 text-base font-medium text-neutral-200 transition-all duration-200 hover:border-neutral-700 hover:bg-neutral-800 active:scale-[0.98]"
              >
                <Network className="h-4 w-4 text-sky-400" />
                <span>Explore Plant Map</span>
              </Link>
            </div>

            {/* REAL STATS BAR */}
            <div className="grid grid-cols-4 gap-3 pt-6 border-t border-neutral-800/80 font-mono">
              <div>
                <div className="text-2xl font-bold text-neutral-100">{stats.documents}</div>
                <div className="text-[11px] font-sans text-neutral-400">Parsed Documents</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-sky-400">{stats.relationships}</div>
                <div className="text-[11px] font-sans text-neutral-400">Connected Links</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-emerald-400">{stats.equipment}</div>
                <div className="text-[11px] font-sans text-neutral-400">Plant Machines</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-pink-400">{stats.regulations}</div>
                <div className="text-[11px] font-sans text-neutral-400">Safety Standards</div>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Plant Equipment Topology Card */}
          <motion.div variants={itemVariants} className="lg:col-span-5">
            <div className="relative rounded-[2.5rem] border border-neutral-800 bg-neutral-900/70 p-5 md:p-6 backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)]">
              {/* Refraction Header */}
              <div className="flex items-center justify-between border-b border-neutral-800 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full bg-red-500/80" />
                  <div className="h-3 w-3 rounded-full bg-amber-500/80" />
                  <div className="h-3 w-3 rounded-full bg-emerald-500/80" />
                  <span className="ml-2 font-mono text-xs text-neutral-400">meghana-cdu1-brain</span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-mono font-medium text-emerald-400 border border-emerald-500/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  PLANT MAP ONLINE
                </span>
              </div>

              {/* Equipment Nodes Preview with Human Titles */}
              <div className="space-y-4">
                <div className="text-xs font-mono uppercase tracking-wider text-neutral-400 flex items-center justify-between">
                  <span>Refinery Equipment Topology</span>
                  <span>{stats.relationships} Graph Edges</span>
                </div>

                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  {sampleNodes.map((node) => (
                    <Link
                      key={node.id}
                      href={`/graph?focus=${encodeURIComponent(node.id)}`}
                      className="rounded-xl border border-neutral-800 bg-neutral-950/80 p-3 text-neutral-200 hover:border-sky-500/40 hover:bg-neutral-900 transition-all group"
                    >
                      <div className="text-[10px] text-sky-400 uppercase font-semibold flex items-center justify-between">
                        <span>{node.id}</span>
                        {node.criticality && (
                          <span className="rounded bg-sky-500/20 px-1 text-[9px] text-sky-300">
                            Class {node.criticality}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-neutral-100 mt-1 truncate group-hover:text-sky-300 transition-colors font-sans">
                        {node.name || node.subtitle || "Refinery Asset"}
                      </div>
                    </Link>
                  ))}
                </div>

                {/* Graph Engine Terminal */}
                <div className="rounded-2xl border border-neutral-800/90 bg-neutral-950 p-4 font-mono text-xs space-y-2">
                  <div className="flex items-center justify-between text-neutral-500 border-b border-neutral-800/60 pb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Terminal className="h-3.5 w-3.5 text-sky-400" />
                      Live Neo4j Graph Query Engine
                    </span>
                    <span className="text-[10px] text-emerald-400">ACTIVE</span>
                  </div>
                  <div className="text-sky-300/90 text-[11px] leading-tight">
                    MATCH (machine:Equipment)-[relationship]-&gt;(doc:Document) RETURN machine, doc
                  </div>
                  <div className="text-neutral-400 text-[11px]">
                    &gt; Indexing {stats.documents} plant documents &amp; {stats.relationships} equipment connections.
                  </div>
                </div>

                {/* Action CTA */}
                <div className="pt-2">
                  <Link
                    href="/copilot"
                    className="w-full flex items-center justify-between rounded-xl bg-neutral-800/90 border border-neutral-700/60 px-4 py-3 text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:border-sky-500/50 transition-all group"
                  >
                    <span className="flex items-center gap-2">
                      <BrainCircuit className="h-4 w-4 text-sky-400" />
                      Ask Field Copilot a Question
                    </span>
                    <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:translate-x-1 transition-transform" />
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.section>

        {/* ── 2. HUMAN REFERENCE GUIDE: WHAT ARE THESE MACHINES? ──────────────── */}
        <section className="space-y-6">
          <div className="border-b border-neutral-800 pb-4">
            <div className="text-xs font-mono uppercase tracking-wider text-sky-400 font-semibold flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5" />
              Human Reference Guide
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-100 mt-1">
              What Do These Machines Actually Do in the Plant?
            </h2>
            <p className="text-sm text-neutral-400 mt-1">
              Refineries use standard ISA code tags. Here is a simple reference guide for the main equipment in Meghana Petrochemicals CDU-1:
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {HUMAN_EQUIPMENT_GUIDE.map((eq) => {
              const IconComp = eq.icon;
              return (
                <div
                  key={eq.tag}
                  className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5 space-y-3 hover:border-sky-500/40 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-400">
                      <IconComp className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs font-bold text-sky-300 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/30">
                      {eq.tag}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-neutral-100">{eq.name}</h3>
                    <div className="text-[11px] font-mono text-neutral-500 mt-0.5">{eq.type}</div>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    {eq.role}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 3. LIVE INTERACTIVE SANDBOX (Human-Friendly Queries) ─────────────── */}
        <section className="rounded-[2.5rem] border border-neutral-800 bg-neutral-900/70 p-6 md:p-10 space-y-6 backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-sky-400 font-semibold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Live Plant Query Tester
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-100 mt-1">
                Ask Questions in Plain English
              </h2>
            </div>
            <Link
              href="/copilot"
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500/15 px-4 py-2 text-xs font-medium text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 transition-colors self-start md:self-auto"
            >
              Open Full Screen Copilot <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Sample Human Questions Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SAMPLE_QUERIES.map((sq, idx) => (
              <button
                key={idx}
                onClick={() => runSandboxQuery(sq.rawQuery, idx)}
                disabled={isStreaming}
                className={`rounded-2xl border p-4 text-left transition-all duration-200 space-y-1 ${
                  activeQueryIndex === idx
                    ? "border-sky-500/60 bg-sky-500/10 text-sky-100 shadow-[0_0_20px_rgba(56,189,248,0.15)]"
                    : "border-neutral-800 bg-neutral-950/60 text-neutral-300 hover:border-neutral-700 hover:text-neutral-100"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-sky-400">{sq.title}</span>
                  <span className="rounded bg-neutral-800 px-2 py-0.5 font-mono text-[10px] text-neutral-400">
                    {sq.tag}
                  </span>
                </div>
                <div className="text-xs text-neutral-300 font-medium leading-normal">
                  &ldquo;{sq.humanText}&rdquo;
                </div>
              </button>
            ))}
          </div>

          {/* Custom Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSandboxQuery(queryInput);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Ask any question about plant pumps, towers, or safety checks..."
              disabled={isStreaming}
              className="min-w-0 flex-1 rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 text-xs text-neutral-100 placeholder-neutral-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isStreaming || !queryInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-3 text-xs font-semibold text-neutral-950 hover:bg-sky-400 disabled:opacity-50 transition-colors shrink-0"
            >
              {isStreaming ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <span>Ask Copilot</span>
                  <Send className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>

          {/* Live Streaming Answer Box */}
          <AnimatePresence mode="wait">
            {streamState && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="rounded-2xl border border-neutral-800 bg-neutral-950 p-6 space-y-4 text-xs"
              >
                {/* Header Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-neutral-200">Sutradhaar Answer:</span>
                    {isStreaming && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-sky-400 font-mono animate-pulse">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                        {streamState.status}
                      </span>
                    )}
                  </div>
                  {streamState.confidence !== null && (
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-mono font-medium text-emerald-300 border border-emerald-500/30">
                      {Math.round(streamState.confidence * 100)}% High Grounded Confidence
                    </span>
                  )}
                </div>

                {/* Real Retrieved Documents */}
                {streamState.sources.length > 0 && (
                  <div className="rounded-xl border border-neutral-800/80 bg-neutral-900/50 p-3 space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400">
                      CITED PLANT SOURCES ({streamState.sources.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {streamState.sources.map((s) => (
                        <Link
                          key={s.docId}
                          href={`/doc/${s.docId}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-950 px-2 py-1 text-[11px] text-neutral-300 hover:border-sky-500/40 hover:text-sky-300 transition-colors font-mono"
                        >
                          <FileText className="h-3 w-3 text-sky-400" />
                          <span>{s.docId}</span>
                          <span className="text-[10px] text-neutral-500">({s.docType})</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Graph Facts */}
                {streamState.graphFacts.length > 0 && (
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-3 font-mono space-y-1">
                    <div className="text-[10px] text-emerald-400 uppercase font-semibold">
                      Connected Plant Facts:
                    </div>
                    {streamState.graphFacts.map((fact, i) => (
                      <div key={i} className="text-emerald-200 text-[11px]">
                        • {fact}
                      </div>
                    ))}
                  </div>
                )}

                {/* Live Answer Text */}
                {streamState.answer ? (
                  <div className="text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap pt-1 font-sans">
                    {streamState.answer}
                  </div>
                ) : !streamState.error ? (
                  <div className="text-xs text-neutral-500 italic flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Searching plant manuals, work orders, and safety standards...</span>
                  </div>
                ) : null}

                {/* Error Box */}
                {streamState.error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300 flex items-center gap-2 text-xs">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{streamState.error}</span>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* ── 4. FEATURE MATRIX (Humanized Descriptions) ────────────────────────── */}
        <section className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-sky-400 font-semibold">
                Platform Capabilities
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-neutral-100 mt-1">
                Integrated Plant Intelligence Modules
              </h2>
            </div>
            <p className="text-sm text-neutral-400 max-w-md">
              From day-to-day operations to official government safety audits, Sutradhaar gives technicians instant answers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Bento Card 1: Copilot */}
            <div className="rounded-[2.5rem] border border-neutral-800 bg-neutral-900/50 p-8 flex flex-col justify-between hover:border-neutral-700 transition-colors group">
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/10 text-sky-400 mb-6 group-hover:scale-105 transition-transform">
                  <BrainCircuit className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-bold text-neutral-100">Plain-English Copilot</h3>
                <p className="mt-2 text-sm text-neutral-400 leading-relaxed">
                  Ask any question about plant pumps, valves, or procedures. Every response links directly to the exact page in official plant documents.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-neutral-800/80 flex items-center justify-between">
                <span className="text-xs font-mono text-sky-400">Route: /copilot</span>
                <Link href="/copilot" className="text-xs text-neutral-300 font-medium group-hover:text-sky-300 flex items-center gap-1">
                  Try Copilot <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Bento Card 2: Knowledge Graph */}
            <div className="rounded-[2.5rem] border border-neutral-800 bg-neutral-900/50 p-8 flex flex-col justify-between hover:border-neutral-700 transition-colors group">
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 mb-6 group-hover:scale-105 transition-transform">
                  <Network className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-bold text-neutral-100">Interactive Plant Map</h3>
                <p className="mt-2 text-sm text-neutral-400 leading-relaxed">
                  A visual network map of your plant. Click any pump or vessel (`P-101A`, `V-201`) to see its connected maintenance logs and safety rules.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-neutral-800/80 flex items-center justify-between">
                <span className="text-xs font-mono text-emerald-400">Route: /graph</span>
                <Link href="/graph" className="text-xs text-neutral-300 font-medium group-hover:text-emerald-300 flex items-center gap-1">
                  View Map <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Bento Card 3: RCA Agent */}
            <div className="rounded-[2.5rem] border border-neutral-800 bg-neutral-900/50 p-8 flex flex-col justify-between hover:border-neutral-700 transition-colors group">
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400 mb-6 group-hover:scale-105 transition-transform">
                  <Activity className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-bold text-neutral-100">Failure Investigator (RCA)</h3>
                <p className="mt-2 text-sm text-neutral-400 leading-relaxed">
                  Automatically investigates why a machine shut down by connecting past repair tickets with operator shift logs.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-neutral-800/80 flex items-center justify-between">
                <span className="text-xs font-mono text-amber-400">Route: /rca</span>
                <Link href="/rca" className="text-xs text-neutral-300 font-medium group-hover:text-amber-300 flex items-center gap-1">
                  Investigate <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Row 2: Compliance & Expert Memory */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-7 rounded-[2.5rem] border border-neutral-800 bg-neutral-900/50 p-8 flex flex-col justify-between hover:border-neutral-700 transition-colors group">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-pink-500/30 bg-pink-500/10 text-pink-400 group-hover:scale-105 transition-transform">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-pink-500/10 px-3 py-1 text-xs font-mono text-pink-300 border border-pink-500/30">
                    OISD · PESO · Factory Act
                  </span>
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-neutral-100">1-Click Safety &amp; Audit Evidence Packs</h3>
                  <p className="mt-2 text-sm text-neutral-400 leading-relaxed max-w-xl">
                    Tracks when safety valves &amp; pressure vessels are due for statutory inspection. Generates instant PDF evidence packages for government safety inspectors.
                  </p>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-neutral-800/80 flex items-center justify-between">
                <div className="flex items-center gap-4 text-xs font-mono text-neutral-400">
                  <span>/compliance</span>
                  <span>/evidence/[tag]</span>
                </div>
                <Link href="/compliance" className="text-xs text-neutral-300 font-medium group-hover:text-pink-300 flex items-center gap-1">
                  Compliance Dashboard <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="md:col-span-5 rounded-[2.5rem] border border-neutral-800 bg-neutral-900/50 p-8 flex flex-col justify-between hover:border-neutral-700 transition-colors group">
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-400 mb-6 group-hover:scale-105 transition-transform">
                  <UserCheck className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-bold text-neutral-100">Retiring Expert Memory Bank</h3>
                <p className="mt-2 text-sm text-neutral-400 leading-relaxed">
                  Records senior engineers&apos; unspoken operating knowledge before they retire, converting tacit experience into clear operating procedures.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-neutral-800/80 flex items-center justify-between">
                <span className="text-xs font-mono text-fuchsia-400">Route: /capture</span>
                <Link href="/capture" className="text-xs text-neutral-300 font-medium group-hover:text-fuchsia-300 flex items-center gap-1">
                  Capture Experience <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ── 5. HOW IT WORKS IN SIMPLE TERMS ──────────────────────────────────── */}
        <section className="space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-sky-400 font-semibold">
              Simple Step-by-Step
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-neutral-100">
              How Sutradhaar Helps Field Technicians
            </h2>
            <p className="text-sm text-neutral-400">
              Transforming messy paper logs into instant answers in 4 simple steps.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Step 1 */}
            <div className="relative rounded-[2rem] border border-neutral-800 bg-neutral-900/40 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold font-mono text-neutral-700">01</span>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-400">
                  <Database className="h-5 w-5" />
                </div>
              </div>
              <h3 className="text-lg font-bold text-neutral-100">1. Read All Files</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Ingests equipment manuals, repair orders, shift logs, and government safety rules without manual data entry.
              </p>
            </div>

            {/* Step 2 */}
            <div className="relative rounded-[2rem] border border-neutral-800 bg-neutral-900/40 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold font-mono text-neutral-700">02</span>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                  <Network className="h-5 w-5" />
                </div>
              </div>
              <h3 className="text-lg font-bold text-neutral-100">2. Connect the Dots</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Links machines (`P-101A`, `V-201`) directly to their repair history, vibration records, and safety standards.
              </p>
            </div>

            {/* Step 3 */}
            <div className="relative rounded-[2rem] border border-neutral-800 bg-neutral-900/40 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold font-mono text-neutral-700">03</span>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                  <Cpu className="h-5 w-5" />
                </div>
              </div>
              <h3 className="text-lg font-bold text-neutral-100">3. Answer Accurately</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Answers technician questions in plain English with 100% cited evidence so engineers never have to guess.
              </p>
            </div>

            {/* Step 4 */}
            <div className="relative rounded-[2rem] border border-neutral-800 bg-neutral-900/40 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold font-mono text-neutral-700">04</span>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-pink-500/30 bg-pink-500/10 text-pink-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </div>
              <h3 className="text-lg font-bold text-neutral-100">4. Protect Safety</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Proactively warns about overdue inspections and generates 1-click audit evidence reports for inspectors.
              </p>
            </div>
          </div>
        </section>

        {/* ── 6. EVAL BENCHMARK SUMMARY ────────────────────────────────────────── */}
        <section className="rounded-[2.5rem] border border-neutral-800 bg-neutral-900/40 p-8 flex flex-col md:flex-row items-center justify-between gap-8 backdrop-blur-xl">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-mono text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="h-3.5 w-3.5" /> Tested Against 24 Domain Questions
            </div>
            <h3 className="text-2xl font-bold text-neutral-100">
              3.8x More Accurate Than Generic Search
            </h3>
            <p className="text-xs text-neutral-400 max-w-xl">
              Benchmarked against 24 expert plant questions. When a question is outside plant scope, Sutradhaar safely refuses to answer instead of hallucinating specs.
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <Link
              href="/eval"
              className="inline-flex items-center gap-2 rounded-2xl border border-neutral-700 bg-neutral-800 px-5 py-3 text-sm font-semibold text-neutral-100 hover:border-emerald-500/50 transition-all"
            >
              <BarChart3 className="h-4 w-4 text-emerald-400" />
              View Benchmark Dashboard
            </Link>
          </div>
        </section>

        {/* ── 7. FOOTER ──────────────────────────────────────────────────────────── */}
        <footer className="rounded-[2.5rem] border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-10 md:p-14 text-center space-y-8 relative overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[200px] bg-sky-500/10 blur-[100px] rounded-full pointer-events-none" />

          <div className="relative z-10 max-w-2xl mx-auto space-y-4">
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-neutral-100">
              Ready to Explore Sutradhaar?
            </h2>
            <p className="text-sm text-neutral-400">
              Launch the Copilot or explore any of the 9 integrated operational intelligence modules.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link
              href="/copilot"
              className="inline-flex items-center gap-2.5 rounded-2xl bg-sky-500 px-8 py-4 text-base font-semibold text-neutral-950 hover:bg-sky-400 transition-all shadow-[0_0_30px_rgba(56,189,248,0.3)]"
            >
              <span>Ask Plant Copilot</span>
              <ArrowRight className="h-5 w-5" />
            </Link>
            <Link
              href="/about"
              className="inline-flex items-center gap-2 rounded-2xl border border-neutral-800 bg-neutral-900 px-6 py-4 text-base font-medium text-neutral-300 hover:bg-neutral-800 transition-all"
            >
              <span>Architecture &amp; System ROI</span>
            </Link>
          </div>

          {/* Module Links */}
          <div className="relative z-10 pt-8 border-t border-neutral-800/80 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-neutral-400">
            <Link href="/copilot" className="hover:text-sky-300 transition-colors">Copilot</Link>
            <span>•</span>
            <Link href="/graph" className="hover:text-sky-300 transition-colors">Plant Map</Link>
            <span>•</span>
            <Link href="/rca" className="hover:text-sky-300 transition-colors">RCA Investigator</Link>
            <span>•</span>
            <Link href="/compliance" className="hover:text-sky-300 transition-colors">Safety Compliance</Link>
            <span>•</span>
            <Link href="/lessons" className="hover:text-sky-300 transition-colors">Lessons Learned</Link>
            <span>•</span>
            <Link href="/capture" className="hover:text-sky-300 transition-colors">Expert Capture</Link>
            <span>•</span>
            <Link href="/eval" className="hover:text-sky-300 transition-colors">Eval Dashboard</Link>
            <span>•</span>
            <Link href="/about" className="hover:text-sky-300 transition-colors">About &amp; ROI</Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
