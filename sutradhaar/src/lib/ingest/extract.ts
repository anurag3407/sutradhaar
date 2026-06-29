/**
 * Structured entity + relationship extraction.
 *
 * - Reads a file and builds Claude content blocks per type:
 *     .pdf            -> document block (Claude reads it natively, incl. scans)
 *     .png/.jpg/...   -> image block (P&ID / scanned form vision)
 *     text/markdown   -> text block
 * - Calls Sonnet with output_config.format so we get validated JSON back.
 * - The ontology system prompt is prompt-cached (stable across all docs) to cut
 *   cost across the corpus.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { getAnthropic } from "../anthropic";
import { MODELS } from "../models";
import { EXTRACTION_SCHEMA, type Extraction } from "./types";

const SYSTEM_PROMPT = `You are an industrial knowledge-extraction engine for a refinery's document corpus.
Extract a precise, structured knowledge representation from the document.

Rules:
- Equipment tags: capture every tag (e.g. P-101A, V-201, C-301, TK-402, E-101, K-501) exactly as written, uppercase. For each, give a short name and its role in THIS document (subject, referenced, protects, etc.).
- Regulations: capture standard/regulatory references with their code (e.g. OISD-STD-132, PESO SMPV(U) Rules, Factory Act) and title.
- Persons: names with their role.
- Parameters: named values WITH units and the equipment tag they belong to (e.g. set pressure / 3.85 / barg / V-201). Keep value as a string.
- Events: dated occurrences (failures, tests, inspections, certifications) with the date if present.
- Relationships: meaningful links between entities with a short evidence quote. Examples: V-201 protects C-301; WO-2024-0312 failed_due_to suction transient; SOP-OP-014 supersedes ...; document mentions P-101A. fromType/toType are one of: equipment, regulation, person, document. Use the document's own id (e.g. WO-2024-0312) as a document tag when the relationship involves this document.
- keyFindings: the few load-bearing facts a maintenance/ops engineer would care about.

Critical: extract ONLY what is supported by the document. Do not invent tags, values, dates, or relationships. If something is absent, return an empty array. Accuracy and provenance matter more than completeness.`;

const IMAGE_MEDIA: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "document"; source: { type: "base64"; media_type: string; data: string } }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } };

/** Build Claude content blocks for a file, plus the plain text (for chunking). */
export async function buildContent(
  filePath: string,
): Promise<{ blocks: ContentBlock[]; rawText: string }> {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".pdf") {
    const data = (await fs.readFile(filePath)).toString("base64");
    return {
      blocks: [{ type: "document", source: { type: "base64", media_type: "application/pdf", data } }],
      rawText: "", // PDF text is read by Claude; chunking falls back to the summary/findings
    };
  }
  if (IMAGE_MEDIA[ext]) {
    const data = (await fs.readFile(filePath)).toString("base64");
    return {
      blocks: [{ type: "image", source: { type: "base64", media_type: IMAGE_MEDIA[ext], data } }],
      rawText: "",
    };
  }
  // text / markdown / json / csv
  const rawText = await fs.readFile(filePath, "utf8");
  return { blocks: [{ type: "text", text: rawText }], rawText };
}

export interface ExtractResult {
  extraction: Extraction;
  usage: { input_tokens: number; output_tokens: number };
  model: string;
}

export async function extractFromFile(
  filePath: string,
  docId: string,
): Promise<ExtractResult & { rawText: string }> {
  const client = getAnthropic();
  const { blocks, rawText } = await buildContent(filePath);

  const resp = await client.messages.create({
    model: MODELS.extract,
    max_tokens: 8000,
    system: [
      { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
    ],
    messages: [
      {
        role: "user",
        content: [
          ...blocks,
          {
            type: "text",
            text: `This document's id is "${docId}". Extract the structured knowledge per the schema.`,
          },
        ],
      },
    ],
    output_config: { format: { type: "json_schema", schema: EXTRACTION_SCHEMA } },
  } as never);

  const block = resp.content.find((b) => b.type === "text");
  const jsonText = block && "text" in block ? block.text : "{}";
  const extraction = JSON.parse(jsonText) as Extraction;

  return {
    extraction,
    rawText,
    model: MODELS.extract,
    usage: {
      input_tokens: resp.usage.input_tokens,
      output_tokens: resp.usage.output_tokens,
    },
  };
}
