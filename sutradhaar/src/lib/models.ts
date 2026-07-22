/**
 * Model tiering for Sutradhaar.
 *
 * We deliberately tier by task to keep cost low at scale (a Scalability-score
 * lever): cheap Haiku for routing/classification, Sonnet for bulk extraction,
 * Opus 4.8 (1M context, deepest reasoning) for the user-facing agents.
 *
 * Pricing is USD per 1M tokens (input / output) — used by the cost panel on the
 * eval dashboard. Keep in sync with the Anthropic pricing page.
 */
const DEFAULT_MODEL = process.env.AI_MODEL || "grok-4.5";

export const MODELS = {
  /** Cheap, fast — document classification + routing. */
  classify: DEFAULT_MODEL,
  /** Strong + economical — bulk entity & relationship extraction. */
  extract: DEFAULT_MODEL,
  /** Deepest reasoning, 1M context — Copilot / RCA / Compliance agents. */
  agent: DEFAULT_MODEL,
};

export type ModelTier = keyof typeof MODELS;

/** USD per 1M tokens, keyed by model id. */
export const PRICING: Record<string, { input: number; output: number }> = {
  "grok-4.5": { input: 2, output: 8 },
  "claude-haiku-4-5": { input: 1, output: 5 },
  "claude-sonnet-4-6": { input: 3, output: 15 },
  "claude-opus-4-8": { input: 5, output: 25 },
};

/** Embedding model (Cohere / Voyage AI). */
export function getEmbeddingModel(): string {
  if (process.env.EMBEDDING_MODEL) return process.env.EMBEDDING_MODEL;
  const provider = process.env.EMBEDDING_PROVIDER || (process.env.COHERE_API_KEY ? "cohere" : "voyage");
  return provider === "cohere" ? "embed-english-v3.0" : "voyage-3";
}
export const EMBEDDING_MODEL = getEmbeddingModel();
/** 1024 output dimension (used for the pgvector column). */
export const EMBEDDING_DIM = 1024;

/** Estimate USD cost of a call from a usage object. */
export function estimateCost(
  model: string,
  usage: { input_tokens?: number; output_tokens?: number },
): number {
  const p = PRICING[model];
  if (!p) return 0;
  const inTok = usage.input_tokens ?? 0;
  const outTok = usage.output_tokens ?? 0;
  return (inTok / 1_000_000) * p.input + (outTok / 1_000_000) * p.output;
}
