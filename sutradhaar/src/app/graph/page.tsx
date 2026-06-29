"use client";

/**
 * Knowledge-graph explorer — the "linkage completeness" wow.
 *
 * A force-directed view of the whole Plant Brain: equipment, documents,
 * regulations, people and parameters, with the cross-document edges that pure
 * vector RAG can't produce. Click a node to focus its subgraph; documents deep-
 * link into the citation viewer. Reads the live Neo4j graph when configured,
 * else the deterministic demo snapshot.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
  forceCollide,
  forceX,
  forceY,
  type Simulation,
  type SimulationNodeDatum,
} from "d3-force";

type NodeType = "equipment" | "document" | "regulation" | "person" | "parameter";
interface GNodeData {
  id: string;
  label: string;
  type: NodeType;
  name?: string;
  docType?: string;
  criticality?: string;
  value?: string;
  unit?: string;
  subtitle?: string;
}
type GNode = GNodeData & SimulationNodeDatum;
interface GLink {
  source: string | GNode;
  target: string | GNode;
  type: string;
}
interface GraphResponse {
  source: "live" | "demo";
  stats: { equipment: number; documents: number; regulations: number; persons: number; parameters: number; relationships: number };
  nodes: GNodeData[];
  edges: { source: string; target: string; type: string }[];
}

const TYPE_META: Record<NodeType, { color: string; label: string; r: number }> = {
  equipment: { color: "#38bdf8", label: "Equipment", r: 13 },
  document: { color: "#a78bfa", label: "Document", r: 8 },
  regulation: { color: "#f472b6", label: "Regulation", r: 10 },
  person: { color: "#fbbf24", label: "Person", r: 8 },
  parameter: { color: "#94a3b8", label: "Parameter", r: 6 },
};
const HERO = "P-101A";

function radiusOf(n: GNodeData): number {
  const base = TYPE_META[n.type].r;
  if (n.type === "equipment" && n.criticality === "A") return base + 3;
  return base;
}
function nodeId(end: string | GNode): string {
  return typeof end === "object" ? end.id : end;
}

export default function GraphPage() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<Simulation<GNode, GLink> | null>(null);
  const nodesRef = useRef<GNode[]>([]);
  const linksRef = useRef<GLink[]>([]);
  const [, setFrame] = useState(0);

  const [size, setSize] = useState({ w: 800, h: 600 });
  const [resp, setResp] = useState<GraphResponse | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<NodeType>>(new Set());
  const [query, setQuery] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });

  // ── measure container ──────────────────────────────────────────────────────
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // ── load graph ─────────────────────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    fetch("/api/graph")
      .then((r) => r.json())
      .then((d: GraphResponse) => {
        if (alive) setResp(d);
      })
      .catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
    };
  }, []);

  // ── focus a node from ?focus=TAG (deep links from doc / compliance views) ────
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    pendingFocus.current = new URLSearchParams(window.location.search).get("focus");
  }, []);
  useEffect(() => {
    if (!resp || !pendingFocus.current) return;
    const id = pendingFocus.current.toUpperCase();
    pendingFocus.current = null;
    const t = setTimeout(() => focusNode(id), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resp]);

  // ── (re)build simulation when data or visible types change ──────────────────
  useEffect(() => {
    if (!resp) return;
    const visible = resp.nodes.filter((n) => !hidden.has(n.type));
    const visibleIds = new Set(visible.map((n) => n.id));
    const nodes: GNode[] = visible.map((n) => ({ ...n }));
    const links: GLink[] = resp.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => ({ source: e.source, target: e.target, type: e.type }));

    nodesRef.current = nodes;
    linksRef.current = links;

    const sim = forceSimulation<GNode>(nodes)
      .force("link", forceLink<GNode, GLink>(links).id((d) => d.id).distance((l) => (l.type === "FEEDS" ? 70 : 55)).strength(0.25))
      .force("charge", forceManyBody().strength(-260))
      .force("center", forceCenter(size.w / 2, size.h / 2))
      .force("collide", forceCollide<GNode>().radius((d) => radiusOf(d) + 8))
      .force("x", forceX(size.w / 2).strength(0.04))
      .force("y", forceY(size.h / 2).strength(0.04));

    sim.on("tick", () => setFrame((f) => (f + 1) % 1_000_000));
    simRef.current = sim;
    return () => {
      sim.stop();
    };
  }, [resp, hidden, size.w, size.h]);

  // ── neighbour highlight ──────────────────────────────────────────────────────
  const active = hovered ?? selected;
  const neighborSet = useMemo(() => {
    if (!active || !resp) return null;
    const set = new Set<string>([active]);
    for (const e of resp.edges) {
      if (e.source === active) set.add(e.target);
      if (e.target === active) set.add(e.source);
    }
    return set;
  }, [active, resp]);

  const selectedNode = useMemo(
    () => (selected ? nodesRef.current.find((n) => n.id === selected) ?? resp?.nodes.find((n) => n.id === selected) : null),
    [selected, resp],
  );
  const connections = useMemo(() => {
    if (!selected || !resp) return [];
    const out: { other: GNodeData; type: string; dir: "out" | "in" }[] = [];
    const byId = new Map(resp.nodes.map((n) => [n.id, n]));
    for (const e of resp.edges) {
      if (e.source === selected) {
        const other = byId.get(e.target);
        if (other) out.push({ other, type: e.type, dir: "out" });
      } else if (e.target === selected) {
        const other = byId.get(e.source);
        if (other) out.push({ other, type: e.type, dir: "in" });
      }
    }
    return out.sort((a, b) => a.other.type.localeCompare(b.other.type));
  }, [selected, resp]);

  // ── pointer: node drag + background pan ──────────────────────────────────────
  const drag = useRef<{ kind: "node" | "pan"; id?: string; startX: number; startY: number; vx: number; vy: number } | null>(null);
  function toGraph(clientX: number, clientY: number) {
    const rect = wrapRef.current!.getBoundingClientRect();
    return { x: (clientX - rect.left - view.x) / view.k, y: (clientY - rect.top - view.y) / view.k };
  }
  function onNodePointerDown(e: React.PointerEvent, n: GNode) {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const g = toGraph(e.clientX, e.clientY);
    drag.current = { kind: "node", id: n.id, startX: g.x, startY: g.y, vx: 0, vy: 0 };
    simRef.current?.alphaTarget(0.3).restart();
    n.fx = n.x;
    n.fy = n.y;
  }
  function onBgPointerDown(e: React.PointerEvent) {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { kind: "pan", startX: e.clientX, startY: e.clientY, vx: view.x, vy: view.y };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    if (d.kind === "node") {
      const g = toGraph(e.clientX, e.clientY);
      const n = nodesRef.current.find((x) => x.id === d.id);
      if (n) {
        n.fx = g.x;
        n.fy = g.y;
      }
    } else {
      setView((v) => ({ ...v, x: d.vx + (e.clientX - d.startX), y: d.vy + (e.clientY - d.startY) }));
    }
  }
  function onPointerUp() {
    const d = drag.current;
    if (d?.kind === "node") {
      const n = nodesRef.current.find((x) => x.id === d.id);
      if (n) {
        n.fx = null;
        n.fy = null;
      }
      simRef.current?.alphaTarget(0);
    }
    drag.current = null;
  }
  function onWheel(e: React.WheelEvent) {
    const rect = wrapRef.current!.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setView((v) => {
      const k = Math.min(3, Math.max(0.25, v.k * factor));
      // zoom toward cursor
      return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
    });
  }

  function focusNode(id: string) {
    setSelected(id);
    const n = nodesRef.current.find((x) => x.id === id);
    if (n && n.x != null && n.y != null) {
      const k = Math.max(view.k, 1.1);
      setView({ k, x: size.w / 2 - n.x * k, y: size.h / 2 - n.y * k });
    }
  }
  function runSearch() {
    const q = query.trim().toLowerCase();
    if (!q || !resp) return;
    const hit =
      resp.nodes.find((n) => n.id.toLowerCase() === q) ??
      resp.nodes.find((n) => n.id.toLowerCase().includes(q)) ??
      resp.nodes.find((n) => (n.name ?? "").toLowerCase().includes(q));
    if (hit) focusNode(hit.id);
  }
  function toggleType(t: NodeType) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  }

  const nodes = nodesRef.current;
  const links = linksRef.current;

  return (
    <div className="flex h-full flex-col">
      {/* header */}
      <header className="z-10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-neutral-800 px-4 py-2.5">
        <span className="font-semibold tracking-tight">Knowledge Graph</span>
        {resp && (
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${resp.source === "live" ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30" : "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"}`}>
            {resp.source === "live" ? "live · Neo4j" : "demo snapshot"}
          </span>
        )}
        {resp && (
          <span className="text-[11px] text-neutral-500">
            {resp.stats.equipment} equipment · {resp.stats.documents} docs · {resp.stats.regulations} regs · {resp.stats.relationships} links
          </span>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runSearch()}
            placeholder="Find a tag…"
            className="w-32 rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-xs outline-none focus:border-sky-600 sm:w-44"
          />
          <button onClick={() => focusNode(HERO)} className="rounded-lg bg-sky-600/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-600">
            Focus {HERO}
          </button>
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        {/* legend / filters */}
        <div className="absolute left-3 top-3 z-10 rounded-xl border border-neutral-800 bg-neutral-900/85 p-2.5 text-xs backdrop-blur">
          <p className="mb-1.5 font-medium text-neutral-300">Filter</p>
          {(Object.keys(TYPE_META) as NodeType[]).map((t) => (
            <button key={t} onClick={() => toggleType(t)} className={`mb-1 flex w-full items-center gap-2 rounded px-1 py-0.5 ${hidden.has(t) ? "opacity-35" : ""}`}>
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: TYPE_META[t].color }} />
              <span className="text-neutral-300">{TYPE_META[t].label}</span>
            </button>
          ))}
        </div>

        {!resp && !error && (
          <div className="absolute inset-0 grid place-items-center text-sm text-neutral-500">Loading graph…</div>
        )}
        {error && <div className="absolute inset-0 grid place-items-center text-sm text-red-300">{error}</div>}

        <div
          ref={wrapRef}
          className="h-full w-full touch-none select-none"
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          <svg width={size.w} height={size.h} onPointerDown={onBgPointerDown} onWheel={onWheel} className="block">
            <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
              {/* edges */}
              <g>
                {links.map((l, i) => {
                  const s = typeof l.source === "object" ? l.source : nodes.find((n) => n.id === l.source);
                  const t = typeof l.target === "object" ? l.target : nodes.find((n) => n.id === l.target);
                  if (!s || !t || s.x == null || t.x == null) return null;
                  const touches = active && (nodeId(l.source) === active || nodeId(l.target) === active);
                  const op = active ? (touches ? 0.85 : 0.04) : 0.16;
                  return (
                    <line
                      key={i}
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke={touches ? "#7dd3fc" : "#64748b"}
                      strokeWidth={touches ? 1.4 : 0.8}
                      strokeOpacity={op}
                    />
                  );
                })}
              </g>
              {/* nodes */}
              <g>
                {nodes.map((n) => {
                  if (n.x == null || n.y == null) return null;
                  const meta = TYPE_META[n.type];
                  const r = radiusOf(n);
                  const dim = neighborSet ? !neighborSet.has(n.id) : false;
                  const isActive = active === n.id;
                  const showLabel = n.type === "equipment" || n.type === "regulation" || isActive || (neighborSet?.has(n.id) ?? false);
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x},${n.y})`}
                      style={{ cursor: "pointer", opacity: dim ? 0.18 : 1 }}
                      onPointerDown={(e) => onNodePointerDown(e, n)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(n.id);
                      }}
                      onPointerEnter={() => setHovered(n.id)}
                      onPointerLeave={() => setHovered(null)}
                    >
                      {n.id === HERO && <circle r={r + 5} fill="none" stroke={meta.color} strokeOpacity={0.4} strokeWidth={1.5} />}
                      <circle
                        r={r}
                        fill={meta.color}
                        stroke={isActive ? "#fff" : selected === n.id ? "#fff" : "#0a0a0a"}
                        strokeWidth={isActive || selected === n.id ? 2 : 1}
                      />
                      {showLabel && (
                        <text
                          x={r + 3}
                          y={3}
                          fontSize={n.type === "equipment" ? 11 : 9}
                          fill={dim ? "#475569" : "#e2e8f0"}
                          style={{ pointerEvents: "none", fontWeight: n.type === "equipment" ? 600 : 400 }}
                        >
                          {n.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </g>
          </svg>
        </div>

        {/* detail panel */}
        {selectedNode && (
          <div className="absolute bottom-3 right-3 left-3 z-10 max-h-[55%] overflow-y-auto rounded-xl border border-neutral-800 bg-neutral-900/95 p-3.5 backdrop-blur sm:left-auto sm:w-80">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: TYPE_META[selectedNode.type].color }} />
                  <span className="font-semibold">{selectedNode.label}</span>
                </div>
                <p className="mt-0.5 text-xs text-neutral-400">
                  {selectedNode.name ?? selectedNode.subtitle ?? TYPE_META[selectedNode.type].label}
                  {selectedNode.criticality && <span className="ml-1 text-amber-300">· crit {selectedNode.criticality}</span>}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="text-neutral-500 hover:text-neutral-200">✕</button>
            </div>

            {(selectedNode.type === "document" || selectedNode.type === "regulation") && (
              <Link href={`/doc/${selectedNode.id}`} className="mt-2 inline-flex rounded-lg bg-violet-600/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-violet-600">
                Open document →
              </Link>
            )}

            <p className="mt-3 mb-1 text-[11px] font-medium uppercase tracking-wide text-neutral-500">
              {connections.length} connections
            </p>
            <div className="space-y-1">
              {connections.map((c, i) => (
                <button
                  key={i}
                  onClick={() => focusNode(c.other.id)}
                  className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-neutral-800"
                >
                  <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: TYPE_META[c.other.type].color }} />
                  <span className="font-medium text-neutral-200">{c.other.label}</span>
                  <span className="ml-auto shrink-0 text-[10px] text-neutral-500">{c.type.toLowerCase().replace(/_/g, " ")}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* hint */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-0 text-[10px] text-neutral-600">
          scroll to zoom · drag to pan · click a node to focus
        </div>
      </div>
    </div>
  );
}
