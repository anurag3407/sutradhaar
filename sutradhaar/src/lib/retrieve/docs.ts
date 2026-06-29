/**
 * Fetch full document rows by doc_id (used to give the answer model the actual
 * source text as citation-enabled document blocks).
 */
import { getSql } from "../db";

export interface SourceDoc {
  docId: string;
  docType: string;
  title: string;
  text: string;
}

export async function getDocumentsByIds(docIds: string[]): Promise<SourceDoc[]> {
  if (!docIds.length) return [];
  const sql = getSql();
  const rows = await sql<{ doc_id: string; doc_type: string; title: string | null; raw_text: string | null }[]>`
    select doc_id, doc_type, title, raw_text
    from documents
    where doc_id = any(${docIds})
  `;
  // preserve the requested order (graph-priority first)
  const byId = new Map(rows.map((r) => [r.doc_id, r]));
  return docIds
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map((r) => ({
      docId: r.doc_id,
      docType: r.doc_type,
      title: r.title ?? r.doc_id,
      text: r.raw_text ?? "",
    }));
}
