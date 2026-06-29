/**
 * GET /api/graph — the whole knowledge graph for the explorer.
 *
 * Live-first: reads the real Neo4j graph when it's configured + populated;
 * otherwise falls back to the deterministic demo snapshot so the explorer always
 * renders. `source` tells the UI which path served the data.
 */
import { fetchFullGraph, graphStats } from "@/lib/retrieve/graph-queries";
import { demoGraph, demoStats } from "@/lib/demo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [graph, stats] = await Promise.all([fetchFullGraph(), graphStats()]);
    if (graph.nodes.length > 0) {
      return Response.json({ source: "live", stats, ...graph });
    }
  } catch {
    // Neo4j unconfigured or unreachable → demo snapshot below.
  }
  const graph = demoGraph(true);
  return Response.json({ source: "demo", stats: demoStats(), ...graph });
}
