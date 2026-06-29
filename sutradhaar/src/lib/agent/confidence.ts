/**
 * Transparent, calibrated confidence — deliberately a deterministic heuristic
 * over the retrieval signals (so it's explainable on the eval dashboard), then
 * lowered if the model declined for lack of evidence.
 */
import type { Evidence } from "../retrieve/retrieve";

export const INSUFFICIENT_MARKER = "INSUFFICIENT_EVIDENCE";

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

/** Pre-answer confidence from how well the corpus covers the question. */
export function retrievalConfidence(ev: Evidence): number {
  if (ev.documents.length === 0) return 0.08;
  const sim = clamp(ev.maxSimilarity, 0, 1); // best semantic match
  const graphBoost = (Math.min(ev.graphFacts.length, 6) / 6) * 0.18; // cross-doc links
  const coverage = 0.08; // we found at least one source
  return clamp(sim * 0.72 + graphBoost + coverage, 0.05, 0.97);
}

/** Final confidence + sufficiency, given the produced answer text. */
export function finalizeConfidence(
  ev: Evidence,
  answerText: string,
): { confidence: number; sufficient: boolean } {
  const base = retrievalConfidence(ev);
  const refused = answerText.trimStart().startsWith(INSUFFICIENT_MARKER);
  if (refused) return { confidence: Math.min(base, 0.25), sufficient: false };
  return { confidence: base, sufficient: true };
}
