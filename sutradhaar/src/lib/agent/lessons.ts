/**
 * Lessons-Learned & Failure Intelligence engine (Phase 5).
 *
 * Analyses incident / near-miss / work-order history for systemic patterns
 * invisible to any single review, then writes the PROACTIVE WARNINGS that should
 * be pushed to operational teams before similar conditions recur. Runs on demand
 * here; designed to run as a scheduled job (see src/lib/jobs/proactive-scan.ts).
 */
import { getAnthropic, ADAPTIVE_THINKING, AGENT_EFFORT } from "../anthropic";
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

  const docBlocks = docs.map((d) => ({
    type: "document" as const,
    source: { type: "text" as const, media_type: "text/plain" as const, data: d.text.slice(0, MAX_DOC_CHARS) },
    title: d.docId,
    context: `${d.docType}: ${d.title}`,
    citations: { enabled: true },
  }));

  const patternBlock = patterns.length
    ? `DETECTED PATTERNS (deterministic):\n${patterns.map((p) => `- ${p.tag}: ${p.insight} Events: ${p.events.map((e) => `${e.date}/${e.docId}`).join(", ")}.`).join("\n")}`
    : "DETECTED PATTERNS: (none)";

  yield { type: "status", message: "Synthesising lessons & proactive warnings…" };

  const client = getAnthropic();
  try {
    const stream = client.messages.stream({
      model: MODELS.agent,
      max_tokens: 2200,
      thinking: ADAPTIVE_THINKING,
      output_config: AGENT_EFFORT,
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            ...docBlocks,
            { type: "text", text: patternBlock },
            { type: "text", text: "Produce the lessons-learned brief and proactive warnings. Use only the sources above and cite [DOC-ID] inline." },
          ],
        },
      ],
    } as never);

    for await (const event of stream as unknown as AsyncIterable<{ type: string; delta?: { type?: string; text?: string; thinking?: string } }>) {
      if (event.type === "content_block_delta" && event.delta) {
        if (event.delta.type === "thinking_delta" && event.delta.thinking) yield { type: "reasoning", text: event.delta.thinking };
        else if (event.delta.type === "text_delta" && event.delta.text) yield { type: "delta", text: event.delta.text };
      }
    }
  } catch (e) {
    yield { type: "error", message: `Synthesis failed: ${(e as Error).message}` };
    return;
  }

  yield { type: "final", source: ev.source };
}
