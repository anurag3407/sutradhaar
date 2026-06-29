/**
 * Document classification with Haiku (cheap, fast). Returns the doc type plus a
 * confidence. A folder/path hint is provided as a prior but the model decides.
 */
import { getAnthropic } from "../anthropic";
import { MODELS } from "../models";
import { DOC_TYPES, type DocType } from "./types";

const CLASSIFY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    docType: { type: "string", enum: [...DOC_TYPES] },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: ["docType", "confidence"],
} as const;

export interface Classification {
  docType: DocType;
  confidence: "high" | "medium" | "low";
}

export async function classifyDocument(
  text: string,
  hint?: string,
): Promise<Classification> {
  const client = getAnthropic();
  const sample = text.slice(0, 4000);
  const resp = await client.messages.create({
    model: MODELS.classify,
    max_tokens: 200,
    system:
      "You classify industrial plant documents into a fixed set of types. " +
      "Decide from the content. Types: work_order, inspection, pid (P&ID/engineering drawing), " +
      "sop (standard operating procedure), manual (OEM manual), incident (incident/near-miss), " +
      "regulation, register (equipment register), overview, other.",
    messages: [
      {
        role: "user",
        content:
          (hint ? `Folder hint: ${hint}\n\n` : "") +
          `Document content (first part):\n\n${sample}`,
      },
    ],
    // structured output (cast: output_config may be newer than installed types)
    output_config: { format: { type: "json_schema", schema: CLASSIFY_SCHEMA } },
  } as never);

  const block = resp.content.find((b) => b.type === "text");
  const text2 = block && "text" in block ? block.text : "{}";
  return JSON.parse(text2) as Classification;
}
