/**
 * Hybrid retrieval: plan -> graph hop (cross-document links) -> vector search
 * (semantic passages) -> assemble a capped, de-duplicated evidence set with the
 * full source documents for citation.
 */
import { searchChunks, type ChunkHit } from "../ingest/vectors";
import { neighborsForTags } from "./graph-queries";
import { getDocumentsByIds, type SourceDoc } from "./docs";
import { planRetrieval, type RetrievalPlan } from "./plan";
import { demoNeighborsForTags, demoDocs } from "../demo";

const MAX_DOCS = 8;

export interface Evidence {
  question: string;
  plan: RetrievalPlan;
  documents: SourceDoc[];
  graphFacts: string[];
  graphDocIds: string[];
  chunkHits: ChunkHit[];
  maxSimilarity: number;
}

export async function retrieve(question: string): Promise<Evidence> {
  const plan = await planRetrieval(question);

  let graph = { facts: [] as string[], docIds: [] as string[], relatedTags: [] as string[] };
  try {
    graph = await neighborsForTags(plan.equipmentTags);
  } catch {
    graph = demoNeighborsForTags(plan.equipmentTags);
  }

  const queries = plan.searchQueries.length ? plan.searchQueries : [question];
  const seen = new Set<string>();
  const hits: ChunkHit[] = [];
  try {
    for (const q of queries) {
      const res = await searchChunks(q, 6);
      for (const h of res) {
        if (!seen.has(h.id)) {
          seen.add(h.id);
          hits.push(h);
        }
      }
    }
  } catch {
    // vector search offline / unconfigured
  }
  hits.sort((a, b) => b.similarity - a.similarity);
  const maxSimilarity = hits[0]?.similarity ?? 0;

  const vectorDocIds = [...new Set(hits.map((h) => h.doc_id))];
  let candidate = [...new Set([...graph.docIds, ...vectorDocIds])].slice(0, MAX_DOCS);

  let documents: SourceDoc[] = [];
  try {
    if (candidate.length) {
      documents = await getDocumentsByIds(candidate);
    }
  } catch {
    // database offline
  }

  if (documents.length === 0) {
    const demog = demoNeighborsForTags(plan.equipmentTags.length ? plan.equipmentTags : ["P-101A"]);
    const byId = new Map(demoDocs().map((d) => [d.docId, d]));
    const targetIds = candidate.length ? candidate : demog.docIds;
    documents = targetIds
      .map((id) => byId.get(id))
      .filter((d): d is NonNullable<typeof d> => Boolean(d))
      .map((d) => ({ docId: d.docId, docType: d.docType, title: d.title, text: d.text }));
    if (!graph.facts.length) graph.facts = demog.facts;
    if (!graph.docIds.length) graph.docIds = demog.docIds;
  }

  return {
    question,
    plan,
    documents,
    graphFacts: graph.facts,
    graphDocIds: graph.docIds,
    chunkHits: hits.slice(0, 8),
    maxSimilarity,
  };
}
