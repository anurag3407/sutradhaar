/**
 * Tag-targeted evidence gathering for the agentic workflows (RCA, etc.).
 *
 * Live-first: graph hop in Neo4j → fetch the connected documents from Supabase.
 * Falls back to the deterministic demo snapshot, so an agent can run with only an
 * Anthropic key configured (no Neo4j / Supabase / Voyage required).
 */
import { neighborsForTags } from "./graph-queries";
import { getDocumentsByIds, type SourceDoc } from "./docs";
import { demoNeighborsForTags, demoDocs } from "../demo";

export interface GatheredEvidence {
  documents: SourceDoc[];
  facts: string[];
  graphDocIds: string[];
  relatedTags: string[];
  source: "live" | "demo";
}

export async function gatherEvidenceForTags(tags: string[]): Promise<GatheredEvidence> {
  const norm = tags.map((t) => t.trim().toUpperCase()).filter(Boolean);
  if (!norm.length) return { documents: [], facts: [], graphDocIds: [], relatedTags: [], source: "demo" };

  // Live path
  try {
    const g = await neighborsForTags(norm);
    if (g.docIds.length) {
      const documents = await getDocumentsByIds(g.docIds);
      if (documents.length) {
        return { documents, facts: g.facts, graphDocIds: g.docIds, relatedTags: g.relatedTags, source: "live" };
      }
    }
  } catch {
    // unconfigured / unreachable → snapshot below
  }

  // Demo snapshot fallback
  const g = demoNeighborsForTags(norm);
  const byId = new Map(demoDocs().map((d) => [d.docId, d]));
  const documents: SourceDoc[] = g.docIds
    .map((id) => byId.get(id))
    .filter((d): d is NonNullable<typeof d> => Boolean(d))
    .map((d) => ({ docId: d.docId, docType: d.docType, title: d.title, text: d.text }));
  return { documents, facts: g.facts, graphDocIds: g.docIds, relatedTags: g.relatedTags, source: "demo" };
}
