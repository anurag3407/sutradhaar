/**
 * Expert-Knowledge Capture (Phase 5) — the knowledge-cliff differentiator.
 *
 * Turns a retiring expert's interview transcript into structured, durable plant
 * knowledge: concrete practices (with the equipment, rationale, and the failure
 * they prevent), a proposed SOP addition that fills the written-procedure gap,
 * and graph additions (subject–relation–object) to encode it. Structured output
 * via output_config.format — no brittle parsing.
 */
import { getAnthropic } from "../anthropic";
import { MODELS } from "../models";

export interface CapturedPractice {
  title: string;
  equipmentTags: string[];
  practice: string;
  rationale: string;
  preventsFailure: string;
  fillsGap: string;
}
export interface GraphAddition {
  from: string;
  type: string;
  to: string;
  note: string;
}
export interface CaptureResult {
  summary: string;
  expert: string;
  practices: CapturedPractice[];
  proposedSopAddition: { sop: string; section: string; text: string };
  graphAdditions: GraphAddition[];
}

const CAPTURE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    expert: { type: "string" },
    practices: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: { type: "string" },
          equipmentTags: { type: "array", items: { type: "string" } },
          practice: { type: "string" },
          rationale: { type: "string" },
          preventsFailure: { type: "string" },
          fillsGap: { type: "string" },
        },
        required: ["title", "equipmentTags", "practice", "rationale", "preventsFailure", "fillsGap"],
      },
    },
    proposedSopAddition: {
      type: "object",
      additionalProperties: false,
      properties: { sop: { type: "string" }, section: { type: "string" }, text: { type: "string" } },
      required: ["sop", "section", "text"],
    },
    graphAdditions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { from: { type: "string" }, type: { type: "string" }, to: { type: "string" }, note: { type: "string" } },
        required: ["from", "type", "to", "note"],
      },
    },
  },
  required: ["summary", "expert", "practices", "proposedSopAddition", "graphAdditions"],
} as const;

const SYSTEM_PROMPT = `You capture a retiring industrial expert's tacit operating knowledge from an interview transcript and structure it for a plant knowledge graph (refinery CDU-1).

From the transcript, extract:
- The expert's name/role if stated (else "Unknown").
- Concrete PRACTICES: the heuristics / procedures the expert actually follows, each with the equipment tags it applies to, the rationale, the specific failure it prevents, and which written-procedure gap it fills.
- A PROPOSED SOP ADDITION: a specific, paste-ready paragraph for the relevant SOP and section.
- GRAPH ADDITIONS: subject–relation–object triples that encode the knowledge (e.g. P-101A —REQUIRES→ slow staged changeover).

Use ONLY what the transcript supports. Normalise equipment tags to plant convention (e.g. P-101A, TK-401). Be specific and operational — this is replacing knowledge that is about to walk out the door.`;

export async function runCapture(transcript: string): Promise<CaptureResult> {
  const client = getAnthropic();
  const resp = await client.messages.create({
    model: MODELS.extract,
    max_tokens: 1500,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: `INTERVIEW TRANSCRIPT:\n\n${transcript}` }],
    output_config: { format: { type: "json_schema", schema: CAPTURE_SCHEMA } },
  } as never);

  const block = (resp.content as Array<{ type: string; text?: string }>).find((b) => b.type === "text");
  const json = block?.text ?? "{}";
  return JSON.parse(json) as CaptureResult;
}
