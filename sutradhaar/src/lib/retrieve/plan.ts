/**
 * Lightweight retrieval planner: a structured Sonnet call that pulls the
 * equipment tags / regulation codes / intent / search queries out of a question
 * so we can do a targeted graph hop + vector search.
 */
import { getAnthropic } from "../anthropic";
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

const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    equipmentTags: { type: "array", items: { type: "string" } },
    regulationCodes: { type: "array", items: { type: "string" } },
    intent: { type: "string", enum: [...INTENTS] },
    searchQueries: { type: "array", items: { type: "string" } },
  },
  required: ["equipmentTags", "regulationCodes", "intent", "searchQueries"],
} as const;

export async function planRetrieval(question: string): Promise<RetrievalPlan> {
  const client = getAnthropic();
  const resp = await client.messages.create({
    model: MODELS.extract,
    max_tokens: 400,
    system:
      "You plan retrieval for an industrial plant knowledge assistant (refinery CDU). " +
      "From the user's question, extract: equipment tags explicitly mentioned or strongly implied " +
      "(e.g. P-101A, V-201, C-301, TK-402); any regulation codes (OISD-STD-132, PESO, Factory Act); " +
      "the intent; and 1-3 concise search queries that would retrieve supporting passages. " +
      "Only include tags/codes actually referenced or strongly implied — do not guess.",
    messages: [{ role: "user", content: question }],
    output_config: { format: { type: "json_schema", schema: PLAN_SCHEMA } },
  } as never);

  const block = resp.content.find((b) => b.type === "text");
  const json = block && "text" in block ? block.text : "{}";
  const plan = JSON.parse(json) as RetrievalPlan;
  // normalise tags
  plan.equipmentTags = (plan.equipmentTags ?? []).map((t) => t.trim().toUpperCase());
  return plan;
}
