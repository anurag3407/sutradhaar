/**
 * Hybrid retrieval: plan -> graph hop (cross-document links) -> vector search
 * (semantic passages) -> assemble a capped, de-duplicated evidence set with the
 * full source documents for citation.
 */
import { searchChunks, type ChunkHit } from "../ingest/vectors";
import { neighborsForTags } from "./graph-queries";
import { getDocumentsByIds, type SourceDoc } from "./docs";
import { planRetrieval, type RetrievalPlan } from "./plan";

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

  // Graph hop (cross-document links for the named equipment).
  const graph = await neighborsForTags(plan.equipmentTags);

  // Vector search over the planned queries (fallback to the raw question).
  const queries = plan.searchQueries.length ? plan.searchQueries : [question];
  const seen = new Set<string>();
  const hits: ChunkHit[] = [];
  for (const q of queries) {
    const res = await searchChunks(q, 6);
    for (const h of res) {
      if (!seen.has(h.id)) {
        seen.add(h.id);
        hits.push(h);
      }
    }
  }
  hits.sort((a, b) => b.similarity - a.similarity);
  const maxSimilarity = hits[0]?.similarity ?? 0;

  // Candidate docs: graph-linked first (priority), then vector hits, capped.
  const vectorDocIds = [...new Set(hits.map((h) => h.doc_id))];
  const candidate = [...new Set([...graph.docIds, ...vectorDocIds])].slice(0, MAX_DOCS);
  const documents = await getDocumentsByIds(candidate);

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
