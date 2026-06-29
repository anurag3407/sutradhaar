/**
 * GET /api/patterns — deterministic systemic-pattern detection (no LLM, instant).
 * Lets the Lessons page show the detected patterns before running the agent.
 */
import { detectPatterns } from "@/lib/data/patterns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ patterns: detectPatterns() });
}
