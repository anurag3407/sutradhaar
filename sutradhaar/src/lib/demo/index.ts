/**
 * Demo snapshot accessors.
 *
 * `snapshot.json` is a deterministic, LLM-free projection of the corpus into a
 * knowledge graph + document store (built by `pnpm snapshot`). It lets the graph
 * explorer, citation viewer, and dashboards render with no external services —
 * and is the offline fallback when Neo4j / Supabase aren't configured.
 *
 * The live data path (Neo4j + pgvector) remains primary; these are fallbacks.
 */
import snapshot from "./snapshot.json";

export type NodeType = "equipment" | "document" | "regulation" | "person" | "parameter";

export interface GraphNode {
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
export interface GraphEdge {
  source: string;
  target: string;
  type: string;
}
export interface DemoDoc {
  docId: string;
  docType: string;
  title: string;
  text: string;
  equipmentTags: string[];
  regulationCodes: string[];
  persons: string[];
  path: string;
}
export interface GraphStats {
  equipment: number;
  documents: number;
  regulations: number;
  persons: number;
  parameters: number;
  relationships: number;
}

interface Snapshot {
  plant: Record<string, unknown>;
  stats: GraphStats;
  nodes: GraphNode[];
  edges: GraphEdge[];
  docs: DemoDoc[];
}

const snap = snapshot as unknown as Snapshot;

export const demoPlant = snap.plant as {
  name?: string;
  site?: string;
  unit?: string;
  capacity?: string;
};

export function demoStats(): GraphStats {
  return snap.stats;
}

/** Whole graph (optionally excluding parameter nodes, which can clutter). */
export function demoGraph(includeParameters = true): { nodes: GraphNode[]; edges: GraphEdge[] } {
  if (includeParameters) return { nodes: snap.nodes, edges: snap.edges };
  const keep = new Set(snap.nodes.filter((n) => n.type !== "parameter").map((n) => n.id));
  return {
    nodes: snap.nodes.filter((n) => keep.has(n.id)),
    edges: snap.edges.filter((e) => keep.has(e.source) && keep.has(e.target)),
  };
}

export function demoDocs(): DemoDoc[] {
  return snap.docs;
}

export function demoDoc(docId: string): DemoDoc | undefined {
  const norm = docId.trim();
  return (
    snap.docs.find((d) => d.docId === norm) ??
    snap.docs.find((d) => d.docId.toLowerCase() === norm.toLowerCase())
  );
}

const nodeById = new Map(snap.nodes.map((n) => [n.id, n]));
export function demoNode(id: string): GraphNode | undefined {
  return nodeById.get(id);
}

/**
 * Cross-document neighbours for a set of equipment tags — the snapshot analogue
 * of the Neo4j `neighborsForTags` read. Returns connected document ids + a set of
 * human-readable facts (used as the offline GraphRAG fallback).
 */
export function demoNeighborsForTags(tags: string[]): {
  docIds: string[];
  facts: string[];
  relatedTags: string[];
} {
  const norm = tags.map((t) => t.trim().toUpperCase());
  const docIds = new Set<string>();
  const facts: string[] = [];
  const related = new Set<string>();

  for (const tag of norm) {
    const node = nodeById.get(tag);
    if (!node || node.type !== "equipment") continue;

    const mentioningDocs: string[] = [];
    for (const e of snap.edges) {
      if (e.type === "MENTIONS" && e.target === tag) {
        const src = nodeById.get(e.source);
        if (src && (src.type === "document" || src.type === "regulation")) mentioningDocs.push(e.source);
      }
      // typed equipment relationships
      if (e.source === tag || e.target === tag) {
        const otherId = e.source === tag ? e.target : e.source;
        const other = nodeById.get(otherId);
        if (!other) continue;
        if (other.type === "equipment" && otherId !== tag) related.add(otherId);
        if (e.type === "PROTECTS" && e.source === tag) facts.push(`${tag} protects ${otherId}.`);
        if (e.type === "PROTECTS" && e.target === tag) facts.push(`${otherId} is protected by ${tag}.`);
        if (e.type === "STANDBY_OF" && e.source === tag) facts.push(`${tag} is the installed standby of ${otherId}.`);
        if (e.type === "FEEDS" && e.source === tag) facts.push(`${tag} feeds ${otherId}.`);
        if (e.type === "FEEDS" && e.target === tag) facts.push(`${otherId} feeds ${tag}.`);
        if (e.type === "HAS_PARAMETER" && e.source === tag && other.type === "parameter") {
          facts.push(`${tag} ${other.name}: ${other.value} ${other.unit}`.trim());
        }
      }
    }
    for (const id of mentioningDocs) docIds.add(id);
    if (mentioningDocs.length) {
      facts.push(`${tag} (${node.name ?? ""}) is referenced in: ${mentioningDocs.join(", ")}.`.replace("()", ""));
    }
  }

  return { docIds: [...docIds], facts: [...new Set(facts)], relatedTags: [...related] };
}
