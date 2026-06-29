/**
 * Shared types + the JSON schema used for structured entity extraction.
 *
 * The schema is fed to Claude via `output_config.format` so extraction returns
 * validated JSON — no brittle parsing. Schema obeys structured-output limits:
 * every object sets additionalProperties:false and lists all props in `required`.
 */

export const DOC_TYPES = [
  "work_order",
  "inspection",
  "pid",
  "sop",
  "manual",
  "incident",
  "regulation",
  "register",
  "overview",
  "other",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const ENTITY_TYPES = [
  "equipment",
  "regulation",
  "person",
  "document",
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export interface ExtractedEquipment {
  tag: string; // normalised equipment tag, e.g. "P-101A"
  name: string;
  role: string; // how it figures in this doc, e.g. "subject" | "referenced" | "protects"
}
export interface ExtractedRegulation {
  code: string; // e.g. "OISD-STD-132"
  title: string;
}
export interface ExtractedPerson {
  name: string;
  role: string;
}
export interface ExtractedParameter {
  name: string; // e.g. "set pressure"
  value: string; // keep as string ("3.85")
  unit: string; // "barg" (empty if none)
  equipmentTag: string; // tag it belongs to (empty if general)
}
export interface ExtractedEvent {
  date: string; // ISO-ish if known, else ""
  description: string;
}
export interface ExtractedRelationship {
  fromTag: string;
  fromType: EntityType;
  toTag: string;
  toType: EntityType;
  type: string; // "protects" | "mentions" | "failed_due_to" | "supersedes" | "references" | ...
  evidence: string; // short quote/justification
}

export interface Extraction {
  docType: DocType;
  title: string;
  summary: string;
  equipment: ExtractedEquipment[];
  regulations: ExtractedRegulation[];
  persons: ExtractedPerson[];
  parameters: ExtractedParameter[];
  events: ExtractedEvent[];
  relationships: ExtractedRelationship[];
  keyFindings: string[];
}

/** JSON Schema for output_config.format (structured outputs). */
export const EXTRACTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    docType: { type: "string", enum: [...DOC_TYPES] },
    title: { type: "string" },
    summary: { type: "string" },
    equipment: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          tag: { type: "string" },
          name: { type: "string" },
          role: { type: "string" },
        },
        required: ["tag", "name", "role"],
      },
    },
    regulations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          code: { type: "string" },
          title: { type: "string" },
        },
        required: ["code", "title"],
      },
    },
    persons: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          role: { type: "string" },
        },
        required: ["name", "role"],
      },
    },
    parameters: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          value: { type: "string" },
          unit: { type: "string" },
          equipmentTag: { type: "string" },
        },
        required: ["name", "value", "unit", "equipmentTag"],
      },
    },
    events: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          date: { type: "string" },
          description: { type: "string" },
        },
        required: ["date", "description"],
      },
    },
    relationships: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          fromTag: { type: "string" },
          fromType: { type: "string", enum: [...ENTITY_TYPES] },
          toTag: { type: "string" },
          toType: { type: "string", enum: [...ENTITY_TYPES] },
          type: { type: "string" },
          evidence: { type: "string" },
        },
        required: ["fromTag", "fromType", "toTag", "toType", "type", "evidence"],
      },
    },
    keyFindings: { type: "array", items: { type: "string" } },
  },
  required: [
    "docType",
    "title",
    "summary",
    "equipment",
    "regulations",
    "persons",
    "parameters",
    "events",
    "relationships",
    "keyFindings",
  ],
} as const;

/** Normalise an equipment tag for entity resolution (uppercase, collapse spaces). */
export function normalizeTag(tag: string): string {
  return tag.trim().toUpperCase().replace(/\s+/g, "");
}

/** Normalise a person name for entity resolution. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/** Normalise a regulation code. */
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "-").replace(/-+/g, "-");
}
