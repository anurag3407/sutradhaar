/**
 * Knowledge-graph upsert into Neo4j.
 *
 * Entity resolution is MERGE-based: the same equipment tag / regulation code /
 * person name across many documents collapses to a single node — which is what
 * makes "P-101A" link a P&ID, work orders, a manual, inspections and a near-miss
 * into one connected subgraph.
 */
import { runWrite } from "../neo4j";
import {
  normalizeTag,
  normalizeCode,
  normalizeName,
  type Extraction,
  type EntityType,
} from "./types";

/** Create uniqueness constraints (id-empotent). Run once before ingestion. */
export async function ensureConstraints(): Promise<void> {
  const stmts = [
    "CREATE CONSTRAINT equipment_tag IF NOT EXISTS FOR (e:Equipment) REQUIRE e.tag IS UNIQUE",
    "CREATE CONSTRAINT regulation_code IF NOT EXISTS FOR (r:Regulation) REQUIRE r.code IS UNIQUE",
    "CREATE CONSTRAINT person_name IF NOT EXISTS FOR (p:Person) REQUIRE p.name IS UNIQUE",
    "CREATE CONSTRAINT document_id IF NOT EXISTS FOR (d:Document) REQUIRE d.docId IS UNIQUE",
    "CREATE CONSTRAINT parameter_id IF NOT EXISTS FOR (p:Parameter) REQUIRE p.id IS UNIQUE",
  ];
  for (const s of stmts) await runWrite(s);
}

export interface GraphDocMeta {
  docId: string;
  docType: string;
  title: string;
  summary: string;
  sourcePath: string;
}

function sanitizeRelType(t: string): string {
  const s = (t || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!s) return "RELATED";
  return /^[A-Z]/.test(s) ? s : `R_${s}`;
}

function endpoint(type: EntityType, key: string): { label: string; prop: string; key: string } {
  switch (type) {
    case "equipment":
      return { label: "Equipment", prop: "tag", key: normalizeTag(key) };
    case "regulation":
      return { label: "Regulation", prop: "code", key: normalizeCode(key) };
    case "person":
      return { label: "Person", prop: "name", key: normalizeName(key) };
    case "document":
    default:
      return { label: "Document", prop: "docId", key: key.trim() };
  }
}

export async function upsertGraph(meta: GraphDocMeta, ex: Extraction): Promise<void> {
  // 1) Document node
  await runWrite(
    `MERGE (d:Document {docId: $docId})
     SET d.docType=$docType, d.title=$title, d.summary=$summary, d.sourcePath=$sourcePath`,
    meta as unknown as Record<string, unknown>,
  );

  // 2) Equipment (+ MENTIONS with role)
  if (ex.equipment.length) {
    await runWrite(
      `UNWIND $rows AS row
       MERGE (e:Equipment {tag: row.tag})
         ON CREATE SET e.name = row.name
       SET e.name = coalesce(e.name, row.name)
       WITH e, row
       MATCH (d:Document {docId: $docId})
       MERGE (d)-[m:MENTIONS]->(e)
       SET m.role = row.role`,
      {
        docId: meta.docId,
        rows: ex.equipment.map((e) => ({ tag: normalizeTag(e.tag), name: e.name, role: e.role })),
      },
    );
  }

  // 3) Regulations (REFERENCES)
  if (ex.regulations.length) {
    await runWrite(
      `UNWIND $rows AS row
       MERGE (r:Regulation {code: row.code})
       SET r.title = coalesce(r.title, row.title)
       WITH r
       MATCH (d:Document {docId: $docId})
       MERGE (d)-[:REFERENCES]->(r)`,
      {
        docId: meta.docId,
        rows: ex.regulations.map((r) => ({ code: normalizeCode(r.code), title: r.title })),
      },
    );
  }

  // 4) Persons (INVOLVES)
  if (ex.persons.length) {
    await runWrite(
      `UNWIND $rows AS row
       MERGE (p:Person {name: row.name})
       SET p.role = coalesce(p.role, row.role)
       WITH p
       MATCH (d:Document {docId: $docId})
       MERGE (d)-[:INVOLVES]->(p)`,
      {
        docId: meta.docId,
        rows: ex.persons.map((p) => ({ name: normalizeName(p.name), role: p.role })),
      },
    );
  }

  // 5) Parameters (Equipment)-[:HAS_PARAMETER]->(Parameter)
  const params = ex.parameters.filter((p) => p.equipmentTag);
  if (params.length) {
    await runWrite(
      `UNWIND $rows AS row
       MERGE (e:Equipment {tag: row.tag})
       MERGE (p:Parameter {id: row.id})
       SET p.name=row.name, p.value=row.value, p.unit=row.unit, p.source=$docId
       MERGE (e)-[:HAS_PARAMETER]->(p)`,
      {
        docId: meta.docId,
        rows: params.map((p) => {
          const tag = normalizeTag(p.equipmentTag);
          return { tag, id: `${tag}|${p.name.toLowerCase()}`, name: p.name, value: p.value, unit: p.unit };
        }),
      },
    );
  }

  // 6) Typed relationships (rel type sanitised + interpolated; endpoints merged)
  for (const rel of ex.relationships) {
    const a = endpoint(rel.fromType, rel.fromTag);
    const b = endpoint(rel.toType, rel.toTag);
    if (!a.key || !b.key) continue;
    const relType = sanitizeRelType(rel.type);
    await runWrite(
      `MERGE (a:${a.label} {${a.prop}: $aKey})
       MERGE (b:${b.label} {${b.prop}: $bKey})
       MERGE (a)-[r:${relType}]->(b)
       SET r.type=$type, r.evidence=$evidence, r.source=$source`,
      {
        aKey: a.key,
        bKey: b.key,
        type: rel.type,
        evidence: rel.evidence,
        source: meta.docId,
      },
    );
  }
}

/** Wipe the graph (for clean re-ingest). */
export async function clearGraph(): Promise<void> {
  await runWrite("MATCH (n) DETACH DELETE n");
}
