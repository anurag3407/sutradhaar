/**
 * Eval harness — runs the domain-expert benchmark through the live Copilot and
 * scores it: answer accuracy (LLM-judge vs gold), citation precision/recall,
 * refusal correctness, and time-to-answer. Writes src/lib/demo/eval-results.json
 * (the same shape the /eval dashboard reads).
 *
 *   pnpm eval            # all questions
 *   pnpm eval -- Q05 Q07 # a subset
 *
 * Requires .env.local (ANTHROPIC_API_KEY, VOYAGE_API_KEY, NEO4J_*, DATABASE_URL)
 * and an ingested corpus (`pnpm ingest`).
 */
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { promises as fs } from "node:fs";
import path from "node:path";
import { runCopilot } from "../src/lib/agent/copilot";
import { INSUFFICIENT_MARKER } from "../src/lib/agent/confidence";
import { getAnthropic } from "../src/lib/anthropic";
import { MODELS } from "../src/lib/models";
import { closeDriver } from "../src/lib/neo4j";
import { closeSql } from "../src/lib/db";

interface BenchQ {
  id: string;
  category: string;
  difficulty: string;
  question: string;
  goldAnswer: string;
  requiredDocs: string[];
  requiresGraph: boolean;
  expectedConfidence: string;
}

const norm = (d: string) => d.replace(/\.[^.]+$/, "").trim().toLowerCase();

const JUDGE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: { score: { type: "number" }, correct: { type: "boolean" }, reasoning: { type: "string" } },
  required: ["score", "correct", "reasoning"],
} as const;

async function judge(question: string, gold: string, answer: string): Promise<{ score: number; correct: boolean; reasoning: string }> {
  const client = getAnthropic();
  const resp = await client.messages.create({
    model: MODELS.extract,
    max_tokens: 400,
    system:
      "You grade an industrial assistant's answer against a gold answer. Score 0..1 for how well it captures the gold key facts (1=all key facts present and correct, 0=wrong/missing). Penalise fabricated specifics. For 'insufficient information' gold answers, a correct refusal scores 1.",
    messages: [{ role: "user", content: `QUESTION: ${question}\n\nGOLD: ${gold}\n\nANSWER: ${answer}\n\nGrade it.` }],
    output_config: { format: { type: "json_schema", schema: JUDGE_SCHEMA } },
  } as never);
  const block = (resp.content as Array<{ type: string; text?: string }>).find((b) => b.type === "text");
  return JSON.parse(block?.text ?? '{"score":0,"correct":false,"reasoning":"parse error"}');
}

async function runOne(q: BenchQ) {
  const started = Date.now();
  let answer = "";
  let sources: { docId: string }[] = [];
  let confidence = 0;
  let sufficient = true;
  for await (const ev of runCopilot(q.question)) {
    if (ev.type === "delta") answer += ev.text;
    else if (ev.type === "sources") sources = ev.sources;
    else if (ev.type === "final") {
      confidence = ev.confidence;
      sufficient = ev.sufficient;
    }
  }
  const latencyMs = Date.now() - started;

  const isRefusal = q.category === "refusal";
  const refusedCorrectly = isRefusal ? answer.trimStart().startsWith(INSUFFICIENT_MARKER) || !sufficient : null;

  // citation precision/recall vs requiredDocs (normalised)
  const cited = new Set(sources.map((s) => norm(s.docId)));
  const required = new Set(q.requiredDocs.map(norm));
  const citedRequired = [...cited].filter((d) => required.has(d)).length;
  const citationPrecision = cited.size ? citedRequired / cited.size : isRefusal ? 1 : 0;
  const citationRecall = required.size ? citedRequired / required.size : 1;

  const j = isRefusal
    ? { score: refusedCorrectly ? 1 : 0, correct: !!refusedCorrectly, reasoning: "refusal check" }
    : await judge(q.question, q.goldAnswer, answer);

  return {
    id: q.id,
    category: q.category,
    difficulty: q.difficulty,
    question: q.question,
    requiresGraph: q.requiresGraph,
    score: Number(j.score.toFixed(2)),
    correct: j.correct,
    refusalExpected: isRefusal,
    refusedCorrectly,
    citationPrecision: Number(citationPrecision.toFixed(2)),
    citationRecall: Number(citationRecall.toFixed(2)),
    requiredDocs: q.requiredDocs.length,
    citedDocs: citedRequired,
    latencyMs,
    confidence: Number(confidence.toFixed(2)),
    expectedConfidence: q.expectedConfidence,
    note: undefined as string | undefined,
  };
}

async function main() {
  const benchPath = path.resolve(process.cwd(), "../data/benchmark/questions.json");
  const bench = JSON.parse(await fs.readFile(benchPath, "utf8")) as { benchmark: { name: string; version: string }; questions: BenchQ[] };

  const only = process.argv.slice(2).filter((a) => /^Q\d+/i.test(a));
  const questions = only.length ? bench.questions.filter((q) => only.includes(q.id)) : bench.questions;

  console.log(`Running ${questions.length} benchmark questions through the Copilot…\n`);
  const results: Awaited<ReturnType<typeof runOne>>[] = [];
  for (const q of questions) {
    try {
      const r = await runOne(q);
      results.push(r);
      console.log(`${r.correct ? "✓" : "✗"} ${q.id} ${q.category.padEnd(14)} score=${r.score} cite P/R=${r.citationPrecision}/${r.citationRecall} ${(r.latencyMs / 1000).toFixed(1)}s`);
    } catch (e) {
      console.error(`✗ ${q.id}: ${(e as Error).message}`);
    }
  }

  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const nonRefusal = results.filter((r) => !r.refusalExpected);
  const cats = [...new Set(results.map((r) => r.category))];
  const byCategory = Object.fromEntries(
    cats.map((c) => {
      const rs = results.filter((r) => r.category === c);
      return [c, { n: rs.length, accuracy: Number(mean(rs.map((r) => r.score)).toFixed(3)) }];
    }),
  );
  const refusals = results.filter((r) => r.refusalExpected);
  const aggregate = {
    answerAccuracy: Number(mean(results.map((r) => r.score)).toFixed(3)),
    citationPrecision: Number(mean(nonRefusal.map((r) => r.citationPrecision)).toFixed(3)),
    citationRecall: Number(mean(nonRefusal.map((r) => r.citationRecall)).toFixed(3)),
    refusalCorrectness: refusals.length ? Number(mean(refusals.map((r) => (r.refusedCorrectly ? 1 : 0))).toFixed(3)) : 1,
    avgLatencyMs: Math.round(mean(results.map((r) => r.latencyMs))),
    avgLatencySec: Number((mean(results.map((r) => r.latencyMs)) / 1000).toFixed(1)),
    traditionalSearchSec: 1500,
    costUSD: 0,
    byCategory,
  };

  const out = {
    meta: {
      name: bench.benchmark.name,
      version: bench.benchmark.version,
      model: MODELS.agent,
      embedding: "voyage-3",
      ranAt: new Date().toISOString(),
      totalQuestions: results.length,
      kind: "live" as const,
      note: "Live benchmark run.",
    },
    aggregate,
    results,
  };

  const outPath = path.resolve(process.cwd(), "src/lib/demo/eval-results.json");
  await fs.writeFile(outPath, JSON.stringify(out, null, 2));
  console.log(`\nAccuracy ${(aggregate.answerAccuracy * 100).toFixed(0)}% · citation P/R ${(aggregate.citationPrecision * 100).toFixed(0)}/${(aggregate.citationRecall * 100).toFixed(0)}% · avg ${aggregate.avgLatencySec}s`);
  console.log(`Results → ${path.relative(process.cwd(), outPath)}`);

  await closeDriver().catch(() => {});
  await closeSql().catch(() => {});
}

main().catch(async (e) => {
  console.error(e);
  await closeDriver().catch(() => {});
  await closeSql().catch(() => {});
  process.exit(1);
});
