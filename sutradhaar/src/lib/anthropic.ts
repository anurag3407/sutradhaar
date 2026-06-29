/**
 * Shared Anthropic client (official @anthropic-ai/sdk).
 *
 * We use the official SDK directly (not a wrapper) so we get first-class
 * Citations, native PDF/image vision, structured outputs, adaptive thinking,
 * and prompt caching — the building blocks of Sutradhaar's trust layer.
 */
import Anthropic from "@anthropic-ai/sdk";
import { env } from "./env";

let _client: Anthropic | null = null;

/** Lazily-constructed singleton (so importing this file never throws). */
export function getAnthropic(): Anthropic {
  if (!_client) {
    _client = new Anthropic({ apiKey: env.anthropicApiKey() });
  }
  return _client;
}

/**
 * Adaptive thinking config we use on the reasoning agents. `display: "summarized"`
 * so we can stream a readable thinking summary to the UI (otherwise it's omitted
 * by default on Opus 4.8).
 */
export const ADAPTIVE_THINKING = {
  type: "adaptive" as const,
  display: "summarized" as const,
};

/** Default effort for the user-facing agents. */
export const AGENT_EFFORT = { effort: "high" as const };
