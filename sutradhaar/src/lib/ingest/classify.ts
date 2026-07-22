/**
 * Document classification with Haiku (cheap, fast). Returns the doc type plus a
 * confidence. A folder/path hint is provided as a prior but the model decides.
 */
import { generateStructuredOutput } from "../ai";
import { MODELS } from "../models";
import { DOC_TYPES, type DocType } from "./types";

export interface Classification {
  docType: DocType;
  confidence: "high" | "medium" | "low";
}

const CLASSIFY_SCHEMA_DESC = JSON.stringify(
  {
    docType: DOC_TYPES,
    confidence: ["high", "medium", "low"],
  },
  null,
  2,
);

const SYSTEM_PROMPT =
  "You classify industrial plant documents into a fixed set of types. " +
  "Decide from the content. Types: work_order, inspection, pid (P&ID/engineering drawing), " +
  "sop (standard operating procedure), manual (OEM manual), incident (incident/near-miss), " +
  "regulation, register (equipment register), overview, other.";

export async function classifyDocument(
  text: string,
  hint?: string,
): Promise<Classification> {
  const sample = text.slice(0, 4000);
  const prompt =
    (hint ? `Folder hint: ${hint}\n\n` : "") +
    `Document content (first part):\n\n${sample}`;

  const { data } = await generateStructuredOutput<Classification>({
    system: SYSTEM_PROMPT,
    prompt,
    schemaDescription: CLASSIFY_SCHEMA_DESC,
    model: MODELS.classify,
  });

  return data;
}
