/**
 * Lessons-Learned & Failure Intelligence engine (Phase 5).
 *
 * Analyses incident / near-miss / work-order history for systemic patterns
 * invisible to any single review, then writes the PROACTIVE WARNINGS that should
 * be pushed to operational teams before similar conditions recur. Runs on demand
 * here; designed to run as a scheduled job (see src/lib/jobs/proactive-scan.ts).
 */
import { streamLLM } from "../ai";
import { MODELS } from "../models";
import { gatherEvidenceForTags } from "../retrieve/gather";
import { detectPatterns, type SystemicPattern } from "../data/patterns";

export type LessonsEvent =
  | { type: "status"; message: string }
  | { type: "patterns"; patterns: SystemicPattern[] }
  | { type: "sources"; sources: { docId: string; title: string; docType: string }[] }
  | { type: "reasoning"; text: string }
  | { type: "delta"; text: string }
  | { type: "final"; source: "live" | "demo" }
  | { type: "error"; message: string };

const SYSTEM_PROMPT = `You are Sutradhaar's Lessons-Learned & Failure Intelligence agent for a refinery (CDU-1). You read the plant's incident, near-miss and work-order history and find SYSTEMIC patterns no single review would connect, then write proactive warnings to push to operational teams.

Rules:
1. Use ONLY the provided SOURCE DOCUMENTS and DETECTED PATTERNS. Never invent events, tags or dates.
2. Cite every load-bearing claim inline with the document id in square brackets, e.g. "[NM-2019-014]".
3. A proactive warning must be specific and actionable: name the trigger condition, what to check, and the consequence if ignored.

Format in GitHub-flavoured markdown with exactly these sections:
## Systemic patterns
(the recurring mechanisms, each tied to its events across time)
## Proactive warnings
(each as: **Trigger** → what to watch → why it matters, cited)
## Recommended preventive actions

Be concise. These warnings will be shown to field crews.`;

const MAX_DOC_CHARS = 5000;

export async function* runLessons(): AsyncGenerator<LessonsEvent> {
  yield { type: "status", message: "Scanning incident & near-miss history…" };

  const patterns = detectPatterns();
  yield { type: "patterns", patterns };

  const tags = [...new Set(patterns.map((p) => p.tag))];
  let ev;
  try {
    ev = await gatherEvidenceForTags(tags.length ? tags : ["P-101A"]);
  } catch (e) {
    yield { type: "error", message: `Evidence gathering failed: ${(e as Error).message}` };
    return;
  }

  // Bias toward the failure history for the brief.
  const docs = ev.documents.filter((d) => ["incident", "work_order", "inspection", "sop", "manual"].includes(d.docType)).slice(0, 8);
  yield { type: "sources", sources: docs.map((d) => ({ docId: d.docId, title: d.title, docType: d.docType })) };

  if (docs.length === 0) {
    yield { type: "delta", text: "No incident history found to analyse." };
    yield { type: "final", source: ev.source };
    return;
  }

  const docText = docs
    .map((d) => `DOCUMENT [${d.docId}] (${d.docType}: ${d.title}):\n${d.text.slice(0, MAX_DOC_CHARS)}`)
    .join("\n\n");

  const patternBlock = patterns.length
    ? `DETECTED PATTERNS (deterministic):\n${patterns.map((p) => `- ${p.tag}: ${p.insight} Events: ${p.events.map((e) => `${e.date}/${e.docId}`).join(", ")}.`).join("\n")}`
    : "DETECTED PATTERNS: (none)";

  const prompt = `${docText}\n\n${patternBlock}\n\nProduce the lessons-learned brief and proactive warnings. Use only the sources above and cite [DOC-ID] inline.`;

  yield { type: "status", message: "Synthesising lessons & proactive warnings…" };

  try {
    const stream = streamLLM({
      system: SYSTEM_PROMPT,
      prompt,
      model: MODELS.agent,
    });

    for await (const chunk of stream) {
      if (chunk.type === "reasoning") yield { type: "reasoning", text: chunk.text };
      else if (chunk.type === "delta") yield { type: "delta", text: chunk.text };
    }
  } catch (e) {
    yield { type: "error", message: `Synthesis failed: ${(e as Error).message}` };
    return;
  }

  yield { type: "final", source: ev.source };
}
