/**
 * Read-side Cypher helpers over the knowledge graph. The crucial one is
 * `neighborsForTags`: from a set of equipment tags it returns every connected
 * document and a set of human-readable facts — the cross-document links that
 * pure vector RAG can't produce.
 */
import { runRead } from "../neo4j";

export interface GraphNeighbors {
  docIds: string[];
  facts: string[];
  relatedTags: string[];
}

export async function neighborsForTags(tags: string[]): Promise<GraphNeighbors> {
  if (!tags.length) return { docIds: [], facts: [], relatedTags: [] };
  const norm = tags.map((t) => t.trim().toUpperCase());

  const res = await runRead(
    `UNWIND $tags AS tag
     MATCH (e:Equipment {tag: tag})
     OPTIONAL MATCH (d:Document)-[m:MENTIONS]->(e)
     OPTIONAL MATCH (e)-[r]-(n)
     WHERE n:Equipment OR n:Regulation OR n:Document OR n:Person OR n:Parameter
     RETURN e.tag AS tag, e.name AS name,
       collect(DISTINCT d.docId) AS docIds,
       collect(DISTINCT {
         relType: type(r),
         semantic: r.type,
         otherKey: coalesce(n.tag, n.code, n.name, n.docId),
         otherLabel: head(labels(n)),
         value: n.value, unit: n.unit, paramName: n.name
       }) AS rels`,
    { tags: norm },
  );

  const docIds = new Set<string>();
  const facts: string[] = [];
  const relatedTags = new Set<string>();

  for (const rec of res.records) {
    const tag = rec.get("tag") as string;
    const name = (rec.get("name") as string) ?? "";
    const ids = (rec.get("docIds") as (string | null)[]).filter(Boolean) as string[];
    ids.forEach((id) => docIds.add(id));
    if (ids.length) facts.push(`${tag} (${name}) is referenced in: ${ids.join(", ")}.`);

    const rels = rec.get("rels") as Array<{
      relType: string | null;
      semantic: string | null;
      otherKey: string | null;
      otherLabel: string | null;
      value: string | null;
      unit: string | null;
      paramName: string | null;
    }>;
    for (const rel of rels) {
      if (!rel || !rel.otherKey) continue;
      if (rel.otherLabel === "Equipment" && rel.otherKey !== tag) relatedTags.add(rel.otherKey);
      if (rel.otherLabel === "Parameter") {
        facts.push(`${tag} parameter — ${rel.paramName}: ${rel.value ?? ""} ${rel.unit ?? ""}`.trim());
      } else if (rel.relType && rel.relType !== "MENTIONS" && rel.relType !== "HAS_PARAMETER") {
        const verb = rel.semantic || rel.relType;
        facts.push(`${tag} —[${verb}]→ ${rel.otherKey} (${rel.otherLabel}).`);
      }
    }
  }

  return {
    docIds: [...docIds],
    facts: [...new Set(facts)],
    relatedTags: [...relatedTags],
  };
}

/** Canonical graph shape shared by the live read + the demo snapshot. */
export type GqlNodeType = "equipment" | "document" | "regulation" | "person" | "parameter";
export interface GqlNode {
  id: string;
  label: string;
  type: GqlNodeType;
  name?: string;
  docType?: string;
  criticality?: string;
  value?: string;
  unit?: string;
  subtitle?: string;
}
export interface GqlEdge {
  source: string;
  target: string;
  type: string;
}

const LABEL_TYPE: Record<string, GqlNodeType> = {
  Equipment: "equipment",
  Document: "document",
  Regulation: "regulation",
  Person: "person",
  Parameter: "parameter",
};

/**
 * The whole knowledge graph (live Neo4j) projected into the canonical node/edge
 * shape used by the explorer. Each node's `id` is its natural key (tag / docId /
 * code / name / parameter id); relationships become typed edges.
 */
export async function fetchFullGraph(): Promise<{ nodes: GqlNode[]; edges: GqlEdge[] }> {
  const nodeRes = await runRead(
    `MATCH (n)
     WHERE n:Equipment OR n:Document OR n:Regulation OR n:Person OR n:Parameter
     RETURN head(labels(n)) AS label,
       coalesce(n.tag, n.docId, n.code, n.name, n.id) AS id,
       n.name AS name, n.docType AS docType, n.criticality AS criticality,
       n.value AS value, n.unit AS unit, n.title AS title, n.role AS role`,
  );
  const nodes: GqlNode[] = [];
  for (const r of nodeRes.records) {
    const id = r.get("id") as string | null;
    if (!id) continue;
    const type = LABEL_TYPE[r.get("label") as string] ?? "document";
    nodes.push({
      id,
      label: id,
      type,
      name: (r.get("name") as string) ?? undefined,
      docType: (r.get("docType") as string) ?? undefined,
      criticality: (r.get("criticality") as string) ?? undefined,
      value: (r.get("value") as string) ?? undefined,
      unit: (r.get("unit") as string) ?? undefined,
      subtitle:
        (r.get("title") as string) ??
        (r.get("role") as string) ??
        (r.get("name") as string) ??
        undefined,
    });
  }

  const ids = new Set(nodes.map((n) => n.id));
  const edgeRes = await runRead(
    `MATCH (a)-[r]->(b)
     RETURN coalesce(a.tag, a.docId, a.code, a.name, a.id) AS source,
            coalesce(b.tag, b.docId, b.code, b.name, b.id) AS target,
            type(r) AS type`,
  );
  const edges: GqlEdge[] = [];
  const seen = new Set<string>();
  for (const r of edgeRes.records) {
    const source = r.get("source") as string | null;
    const target = r.get("target") as string | null;
    const type = r.get("type") as string;
    if (!source || !target || source === target) continue;
    if (!ids.has(source) || !ids.has(target)) continue;
    const k = `${source}|${type}|${target}`;
    if (seen.has(k)) continue;
    seen.add(k);
    edges.push({ source, target, type });
  }
  return { nodes, edges };
}

/** Whole-graph summary for the explorer / dashboards. */
export async function graphStats(): Promise<{
  equipment: number;
  documents: number;
  regulations: number;
  persons: number;
  relationships: number;
}> {
  const res = await runRead(
    `RETURN
       count{ (e:Equipment) } AS equipment,
       count{ (d:Document) } AS documents,
       count{ (r:Regulation) } AS regulations,
       count{ (p:Person) } AS persons,
       count{ ()-[]->() } AS relationships`,
  );
  const r = res.records[0];
  return {
    equipment: r.get("equipment") as number,
    documents: r.get("documents") as number,
    regulations: r.get("regulations") as number,
    persons: r.get("persons") as number,
    relationships: r.get("relationships") as number,
  };
}
