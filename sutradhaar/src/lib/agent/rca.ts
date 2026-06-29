/**
 * RCA agent — Maintenance Intelligence (Phase 4).
 *
 * Fuses an equipment's full cross-document history (work orders, near-misses,
 * inspections, OEM limits, the P&ID) into a single root-cause analysis that no
 * individual team member would assemble: the recurring mechanism, contributing
 * factors, prioritised recommendations, and the worst-case safety outcome — all
 * cited. Streams like the Copilot; grounded in graph + vector evidence with a
 * deterministic failure timeline.
 */
import { getAnthropic, ADAPTIVE_THINKING, AGENT_EFFORT } from "../anthropic";
import { MODELS } from "../models";
import { gatherEvidenceForTags } from "../retrieve/gather";
import { buildTimeline, type TimelineEvent } from "../data/timeline";
import { INSUFFICIENT_MARKER } from "./confidence";

export type RCAEvent =
  | { type: "status"; message: string }
  | { type: "timeline"; events: TimelineEvent[] }
  | { type: "sources"; sources: { docId: string; title: string; docType: string; viaGraph: boolean }[] }
  | { type: "reasoning"; text: string }
  | { type: "delta"; text: string }
  | { type: "final"; confidence: number; sufficient: boolean; tag: string; source: "live" | "demo" }
  | { type: "error"; message: string };

const SYSTEM_PROMPT = `You are Sutradhaar's Root-Cause Analysis agent for a refinery (Crude Distillation Unit). You produce a rigorous, safety-grade RCA for a single piece of equipment by connecting evidence ACROSS documents and time.

Rules:
1. Use ONLY the provided SOURCE DOCUMENTS, GRAPH FACTS and FAILURE TIMELINE. Never invent tags, dates, set points or events.
2. Cite every load-bearing claim inline with the source document id in square brackets, e.g. "[NM-2019-014]".
3. Your value is connecting the dots: tie near-misses → work orders → inspections → OEM limits → procedure gaps into ONE recurring mechanism where the evidence supports it.
4. If the evidence is insufficient for a confident RCA, begin your reply with the token ${INSUFFICIENT_MARKER} and state what is missing.

Format the report in GitHub-flavoured markdown with exactly these sections:
## Problem
## Recurring root cause
## Contributing factors
## Recommendations
(prioritised; prefix each with **P1**, **P2** or **P3**)
## Worst-case safety outcome

Be concise and practical. Lead with the mechanism, then the evidence, then the actions.`;

const MAX_DOC_CHARS = 6000;

function confidenceFrom(docCount: number, factCount: number): number {
  const c = 0.4 + Math.min(docCount, 6) * 0.085 + Math.min(factCount, 6) * 0.015;
  return Math.max(0.1, Math.min(0.95, Number(c.toFixed(2))));
}

export async function* runRCA(tagInput: string): AsyncGenerator<RCAEvent> {
  const tag = tagInput.trim().toUpperCase();
  if (!tag) {
    yield { type: "error", message: "No equipment tag provided." };
    return;
  }

  yield { type: "status", message: `Gathering ${tag}'s cross-document history…` };

  // Deterministic timeline first (renders even before the model responds).
  const timeline = buildTimeline(tag);
  yield { type: "timeline", events: timeline };

  let ev;
  try {
    ev = await gatherEvidenceForTags([tag]);
  } catch (e) {
    yield { type: "error", message: `Evidence gathering failed: ${(e as Error).message}` };
    return;
  }

  yield {
    type: "sources",
    sources: ev.documents.map((d) => ({ docId: d.docId, title: d.title, docType: d.docType, viaGraph: ev.graphDocIds.includes(d.docId) })),
  };

  if (ev.documents.length === 0) {
    yield { type: "delta", text: `${INSUFFICIENT_MARKER}: No history found for ${tag} in the corpus. Name a known tag (e.g. P-101A).` };
    yield { type: "final", confidence: 0.08, sufficient: false, tag, source: ev.source };
    return;
  }

  const docBlocks = ev.documents.map((d) => ({
    type: "document" as const,
    source: { type: "text" as const, media_type: "text/plain" as const, data: d.text.slice(0, MAX_DOC_CHARS) },
    title: d.docId,
    context: `${d.docType}: ${d.title}`,
    citations: { enabled: true },
  }));

  const factsBlock = ev.facts.length
    ? `CROSS-DOCUMENT GRAPH FACTS:\n${ev.facts.map((f) => `- ${f}`).join("\n")}`
    : "CROSS-DOCUMENT GRAPH FACTS: (none)";
  const timelineBlock = timeline.length
    ? `FAILURE TIMELINE (chronological):\n${timeline.map((e) => `- ${e.date} [${e.docId}] ${e.title}: ${e.summary}`).join("\n")}`
    : "FAILURE TIMELINE: (no dated events found)";

  yield { type: "status", message: "Reasoning over the failure history…" };

  const client = getAnthropic();
  let report = "";
  try {
    const stream = client.messages.stream({
      model: MODELS.agent,
      max_tokens: 2600,
      thinking: ADAPTIVE_THINKING,
      output_config: AGENT_EFFORT,
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            ...docBlocks,
            { type: "text", text: factsBlock },
            { type: "text", text: timelineBlock },
            { type: "text", text: `Produce the root-cause analysis for ${tag}. Use only the sources above and cite [DOC-ID] inline.` },
          ],
        },
      ],
    } as never);

    for await (const event of stream as unknown as AsyncIterable<{ type: string; delta?: { type?: string; text?: string; thinking?: string } }>) {
      if (event.type === "content_block_delta" && event.delta) {
        if (event.delta.type === "thinking_delta" && event.delta.thinking) {
          yield { type: "reasoning", text: event.delta.thinking };
        } else if (event.delta.type === "text_delta" && event.delta.text) {
          report += event.delta.text;
          yield { type: "delta", text: event.delta.text };
        }
      }
    }
  } catch (e) {
    yield { type: "error", message: `RCA generation failed: ${(e as Error).message}` };
    return;
  }

  const refused = report.trimStart().startsWith(INSUFFICIENT_MARKER);
  const confidence = refused ? 0.2 : confidenceFrom(ev.documents.length, ev.facts.length);
  yield { type: "final", confidence, sufficient: !refused, tag, source: ev.source };
}
