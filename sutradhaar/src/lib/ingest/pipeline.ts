/**
 * End-to-end ingestion for ONE document:
 *   extract (Claude vision + structured outputs)
 *   -> classify (Haiku)
 *   -> upsert document + chunk/embed into pgvector
 *   -> upsert entities/relationships into the Neo4j knowledge graph
 */
import path from "node:path";
import { estimateCost } from "../models";
import { extractFromFile } from "./extract";
import { classifyDocument } from "./classify";
import { upsertDocument, indexChunks } from "./vectors";
import { upsertGraph } from "./graph";
import { normalizeTag, type DocType } from "./types";

export interface IngestStats {
  docId: string;
  docType: DocType;
  title: string;
  equipment: number;
  regulations: number;
  persons: number;
  relationships: number;
  parameters: number;
  chunks: number;
  costUSD: number;
}

/** Build embeddable text when the source is a PDF/image (no extracted rawText). */
function synthesizeText(title: string, summary: string, findings: string[], params: { name: string; value: string; unit: string; equipmentTag: string }[]): string {
  const lines = [title, "", summary, ""];
  if (findings.length) lines.push("Key findings:", ...findings.map((f) => `- ${f}`), "");
  if (params.length)
    lines.push(
      "Parameters:",
      ...params.map((p) => `- ${p.equipmentTag} ${p.name}: ${p.value} ${p.unit}`.trim()),
    );
  return lines.join("\n");
}

export async function ingestFile(filePath: string): Promise<IngestStats> {
  const docId = path.basename(filePath).replace(/\.[^.]+$/, "");
  const folderHint = path.basename(path.dirname(filePath));

  // 1) Extract (also returns rawText for text docs)
  const { extraction, rawText, usage, model } = await extractFromFile(filePath, docId);

  // 2) Classify (only when we have text; otherwise trust the extractor's docType)
  let docType: DocType = extraction.docType;
  let confidence = "medium";
  if (rawText.trim()) {
    const cls = await classifyDocument(rawText, folderHint);
    docType = cls.docType;
    confidence = cls.confidence;
  }

  const equipmentTags = [...new Set(extraction.equipment.map((e) => normalizeTag(e.tag)))];
  const title = extraction.title || docId;
  const textForVectors = rawText.trim()
    ? rawText
    : synthesizeText(title, extraction.summary, extraction.keyFindings, extraction.parameters);

  const metadata = {
    summary: extraction.summary,
    equipmentTags,
    regulationCodes: extraction.regulations.map((r) => r.code),
    classification: { docType, confidence },
    extractedBy: model,
    costUSD: estimateCost(model, usage),
  };

  // 3) Vector store: document row + chunks
  const documentId = await upsertDocument({
    docId,
    docType,
    title,
    sourcePath: filePath,
    rawText: textForVectors,
    metadata,
  });
  const chunks = await indexChunks(documentId, docId, textForVectors, {
    docType,
    equipmentTags,
  });

  // 4) Knowledge graph
  await upsertGraph(
    { docId, docType, title, summary: extraction.summary, sourcePath: filePath },
    extraction,
  );

  return {
    docId,
    docType,
    title,
    equipment: extraction.equipment.length,
    regulations: extraction.regulations.length,
    persons: extraction.persons.length,
    relationships: extraction.relationships.length,
    parameters: extraction.parameters.length,
    chunks,
    costUSD: estimateCost(model, usage),
  };
}
