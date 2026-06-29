/**
 * Single-document fetch for the citation viewer. Live Supabase first (the real
 * ingested row, with its extracted equipment tags), demo snapshot as fallback so
 * the viewer always has something to show.
 */
import { getSql } from "../db";
import { demoDoc } from "../demo";

export interface DocView {
  docId: string;
  docType: string;
  title: string;
  text: string;
  equipmentTags: string[];
  regulationCodes: string[];
  persons: string[];
  source: "live" | "demo";
}

export async function getDocView(docId: string): Promise<DocView | null> {
  try {
    const sql = getSql();
    const rows = await sql<
      { doc_id: string; doc_type: string; title: string | null; raw_text: string | null; metadata: Record<string, unknown> | null }[]
    >`
      select doc_id, doc_type, title, raw_text, metadata
      from documents where doc_id = ${docId} limit 1
    `;
    if (rows.length) {
      const r = rows[0];
      const meta = (r.metadata ?? {}) as { equipmentTags?: string[]; regulationCodes?: string[] };
      return {
        docId: r.doc_id,
        docType: r.doc_type,
        title: r.title ?? r.doc_id,
        text: r.raw_text ?? "",
        equipmentTags: meta.equipmentTags ?? [],
        regulationCodes: meta.regulationCodes ?? [],
        persons: [],
        source: "live",
      };
    }
  } catch {
    // not configured / unreachable → demo fallback
  }
  const d = demoDoc(docId);
  if (!d) return null;
  return {
    docId: d.docId,
    docType: d.docType,
    title: d.title,
    text: d.text,
    equipmentTags: d.equipmentTags,
    regulationCodes: d.regulationCodes,
    persons: d.persons,
    source: "demo",
  };
}
