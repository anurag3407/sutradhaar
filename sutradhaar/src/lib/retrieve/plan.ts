/**
 * Lightweight retrieval planner: a structured Sonnet call that pulls the
 * equipment tags / regulation codes / intent / search queries out of a question
 * so we can do a targeted graph hop + vector search.
 */
import { generateStructuredOutput } from "../ai";
import { MODELS } from "../models";

export const INTENTS = [
  "factual",
  "rca",
  "compliance",
  "cross_document",
  "knowledge_gap",
  "other",
] as const;
export type Intent = (typeof INTENTS)[number];

export interface RetrievalPlan {
  equipmentTags: string[];
  regulationCodes: string[];
  intent: Intent;
  searchQueries: string[];
}

const PLAN_SCHEMA_DESC = JSON.stringify(
  {
    equipmentTags: ["string (e.g. P-101A)"],
    regulationCodes: ["string"],
    intent: INTENTS,
    searchQueries: ["string"],
  },
  null,
  2,
);

const SYSTEM_PROMPT =
  "You plan retrieval for an industrial plant knowledge assistant (refinery CDU). " +
  "From the user's question, extract: equipment tags explicitly mentioned or strongly implied " +
  "(e.g. P-101A, V-201, C-301, TK-402); any regulation codes (OISD-STD-132, PESO, Factory Act); " +
  "the intent; and 1-3 concise search queries that would retrieve supporting passages. " +
  "Only include tags/codes actually referenced or strongly implied — do not guess.";

export async function planRetrieval(question: string): Promise<RetrievalPlan> {
  const { data } = await generateStructuredOutput<RetrievalPlan>({
    system: SYSTEM_PROMPT,
    prompt: question,
    schemaDescription: PLAN_SCHEMA_DESC,
    model: MODELS.extract,
  });

  const plan: RetrievalPlan = {
    equipmentTags: (data.equipmentTags ?? []).map((t) => t.trim().toUpperCase()),
    regulationCodes: data.regulationCodes ?? [],
    intent: data.intent ?? "factual",
    searchQueries: data.searchQueries ?? [question],
  };

  return plan;
}
