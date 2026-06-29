/**
 * The Copilot — Sutradhaar's hero feature.
 *
 * GraphRAG answer generation: hybrid retrieval (graph + vector) feeds Opus a set
 * of citation-enabled source documents plus the cross-document graph facts. Opus
 * streams a grounded answer with inline [DOC-ID] citations, adaptive-thinking
 * reasoning, and a hard refusal path when the corpus can't support an answer.
 *
 * Exposed as an async generator of typed events; the route handler serialises
 * them to the browser as NDJSON.
 */
import { getAnthropic, ADAPTIVE_THINKING, AGENT_EFFORT } from "../anthropic";
import { MODELS } from "../models";
import { retrieve, type Evidence } from "../retrieve/retrieve";
import { finalizeConfidence, INSUFFICIENT_MARKER } from "./confidence";

export type CopilotEvent =
  | { type: "status"; message: string }
  | {
      type: "sources";
      sources: { docId: string; title: string; docType: string; similarity: number; viaGraph: boolean }[];
    }
  | { type: "reasoning"; text: string }
  | { type: "delta"; text: string }
  | { type: "citations"; citations: { docId: string; quote: string }[] }
  | {
      type: "final";
      confidence: number;
      sufficient: boolean;
      intent: string;
      tags: string[];
      graphFacts: string[];
    }
  | { type: "error"; message: string };

const SYSTEM_PROMPT = `You are Sutradhaar, an industrial knowledge copilot for a refinery (Crude Distillation Unit). You answer operational, maintenance, engineering and compliance questions for field technicians and engineers.

Absolute rules (safety-grade):
1. Answer ONLY from the provided SOURCE DOCUMENTS and GRAPH FACTS. Never use outside knowledge to state plant-specific facts (tags, set points, dates, certificates).
2. Cite every load-bearing claim inline with the source's document id in square brackets, e.g. "...trips on low suction [WO-2025-0042]". Cite multiple where relevant.
3. Use the GRAPH FACTS to connect information ACROSS documents — that cross-document reasoning is your main value (e.g. tie a near-miss to later work orders to a procedure gap).
4. If the sources do not contain enough to answer safely and specifically, reply with a response that STARTS with the exact token ${INSUFFICIENT_MARKER} on its own, then briefly say what is missing. Do NOT fabricate equipment tags, numbers, dates, or events.
5. Surface safety- and compliance-critical information prominently (e.g. overdue inspections, hydrocarbon-release risk).
6. Be concise and practical — a field technician may be reading this on a phone at 2 a.m. Lead with the answer, then the supporting detail, then any safety warning.`;

const MAX_DOC_CHARS = 6000;

function buildSources(ev: Evidence) {
  const simByDoc = new Map<string, number>();
  for (const h of ev.chunkHits) {
    simByDoc.set(h.doc_id, Math.max(simByDoc.get(h.doc_id) ?? 0, h.similarity));
  }
  const graphSet = new Set(ev.graphDocIds);
  return ev.documents.map((d) => ({
    docId: d.docId,
    title: d.title,
    docType: d.docType,
    similarity: Number((simByDoc.get(d.docId) ?? 0).toFixed(3)),
    viaGraph: graphSet.has(d.docId),
  }));
}

export async function* runCopilot(question: string): AsyncGenerator<CopilotEvent> {
  const q = question.trim();
  if (!q) {
    yield { type: "error", message: "Empty question." };
    return;
  }

  yield { type: "status", message: "Planning retrieval…" };
  let ev: Evidence;
  try {
    ev = await retrieve(q);
  } catch (e) {
    yield { type: "error", message: `Retrieval failed: ${(e as Error).message}` };
    return;
  }

  yield {
    type: "status",
    message: `Found ${ev.documents.length} sources · ${ev.graphFacts.length} graph links`,
  };
  yield { type: "sources", sources: buildSources(ev) };

  // No grounding → refuse fast (trust layer; also the refusal-benchmark path).
  if (ev.documents.length === 0) {
    const msg = `${INSUFFICIENT_MARKER}: I couldn't find anything in the plant corpus that answers this. Nothing was returned from the knowledge graph or document search, so I won't guess. Try naming a specific equipment tag (e.g. P-101A, V-201) or rephrasing.`;
    yield { type: "delta", text: msg };
    yield {
      type: "final",
      confidence: 0.08,
      sufficient: false,
      intent: ev.plan.intent,
      tags: ev.plan.equipmentTags,
      graphFacts: [],
    };
    return;
  }

  // Build citation-enabled document blocks + a graph-facts block.
  const docBlocks = ev.documents.map((d) => ({
    type: "document" as const,
    source: {
      type: "text" as const,
      media_type: "text/plain" as const,
      data: d.text.slice(0, MAX_DOC_CHARS),
    },
    title: d.docId,
    context: `${d.docType}: ${d.title}`,
    citations: { enabled: true },
  }));

  const graphBlock = ev.graphFacts.length
    ? `CROSS-DOCUMENT GRAPH FACTS (from the knowledge graph):\n${ev.graphFacts.map((f) => `- ${f}`).join("\n")}`
    : "CROSS-DOCUMENT GRAPH FACTS: (none for the named equipment)";

  const client = getAnthropic();
  let answer = "";

  yield { type: "status", message: "Reasoning over sources…" };

  try {
    const stream = client.messages.stream({
      model: MODELS.agent,
      max_tokens: 2000,
      thinking: ADAPTIVE_THINKING,
      output_config: AGENT_EFFORT,
      system: [
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
      ],
      messages: [
        {
          role: "user",
          content: [
            ...docBlocks,
            { type: "text", text: graphBlock },
            {
              type: "text",
              text: `QUESTION: ${q}\n\nAnswer using only the sources above. Cite document ids inline in [BRACKETS]. If you cannot answer safely from these sources, start with ${INSUFFICIENT_MARKER}.`,
            },
          ],
        },
      ],
    } as never);

    for await (const event of stream as unknown as AsyncIterable<{
      type: string;
      delta?: { type?: string; text?: string; thinking?: string };
    }>) {
      if (event.type === "content_block_delta" && event.delta) {
        if (event.delta.type === "thinking_delta" && event.delta.thinking) {
          yield { type: "reasoning", text: event.delta.thinking };
        } else if (event.delta.type === "text_delta" && event.delta.text) {
          answer += event.delta.text;
          yield { type: "delta", text: event.delta.text };
        }
      }
    }

    // Best-effort: collect native Claude citations from the final message.
    try {
      const fm = (await (stream as unknown as { finalMessage: () => Promise<{ content: unknown[] }> }).finalMessage());
      const citations: { docId: string; quote: string }[] = [];
      for (const block of fm.content as Array<{ type: string; citations?: unknown[] }>) {
        if (block.type === "text" && Array.isArray(block.citations)) {
          for (const c of block.citations as Array<{ document_title?: string; cited_text?: string }>) {
            if (c.cited_text) {
              citations.push({ docId: c.document_title ?? "", quote: c.cited_text });
            }
          }
        }
      }
      if (citations.length) yield { type: "citations", citations };
    } catch {
      // native citations are a bonus; inline [DOC-ID] + sources list is the reliable path
    }
  } catch (e) {
    yield { type: "error", message: `Answer generation failed: ${(e as Error).message}` };
    return;
  }

  const { confidence, sufficient } = finalizeConfidence(ev, answer);
  yield {
    type: "final",
    confidence,
    sufficient,
    intent: ev.plan.intent,
    tags: ev.plan.equipmentTags,
    graphFacts: ev.graphFacts.slice(0, 8),
  };
}
