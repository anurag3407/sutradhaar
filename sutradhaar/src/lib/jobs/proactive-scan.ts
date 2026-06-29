/**
 * The proactive scan job body — the "agent that proactively pushes warnings"
 * differentiator, packaged as a schedulable unit of work.
 *
 * Wire it to a scheduler in production. Two zero-extra-infra options:
 *
 *   1. Vercel Cron — add to vercel.json:
 *        { "crons": [{ "path": "/api/lessons", "schedule": "0 6 * * *" }] }
 *
 *   2. Inngest — a scheduled function that calls runProactiveScan() and pushes
 *      each warning to ops (Slack / push / work-order system):
 *        inngest.createFunction(
 *          { id: "proactive-scan" },
 *          { cron: "0 6 * * *" },
 *          async () => runProactiveScan(),
 *        )
 *
 * Here we compute the deterministic signals (recurring patterns + unclosed
 * actions). In production the agent narrative (runLessons) would be attached and
 * the warnings delivered to the field.
 */
import { detectPatterns, type SystemicPattern } from "../data/patterns";

export interface ProactiveScanResult {
  ranAt: string;
  patternCount: number;
  highSeverity: number;
  warnings: { tag: string; title: string; insight: string; openAction?: string }[];
  patterns: SystemicPattern[];
}

export function runProactiveScan(now: Date = new Date()): ProactiveScanResult {
  const patterns = detectPatterns();
  const warnings = patterns.map((p) => ({
    tag: p.tag,
    title: p.title,
    insight: p.insight,
    openAction: p.openAction?.title,
  }));
  return {
    ranAt: now.toISOString(),
    patternCount: patterns.length,
    highSeverity: patterns.filter((p) => p.severity === "high").length,
    warnings,
    patterns,
  };
}
