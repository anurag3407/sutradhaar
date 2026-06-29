/**
 * Vector store ops (Supabase Postgres + pgvector): upsert documents, replace a
 * document's chunks with freshly-embedded ones, and search (read path).
 */
import { getSql, toVector } from "../db";
import { embed, embedOne } from "../embeddings";
import { chunkText } from "./chunk";

export interface UpsertDocInput {
  docId: string;
  docType: string;
  title: string;
  sourcePath: string;
  rawText: string;
  metadata: Record<string, unknown>;
}

/** Insert or update a document row; returns its uuid. */
export async function upsertDocument(input: UpsertDocInput): Promise<string> {
  const sql = getSql();
  const rows = await sql<{ id: string }[]>`
    insert into documents (doc_id, doc_type, title, source_path, raw_text, metadata)
    values (${input.docId}, ${input.docType}, ${input.title}, ${input.sourcePath},
            ${input.rawText}, ${sql.json(input.metadata as never)})
    on conflict (doc_id) do update set
      doc_type = excluded.doc_type,
      title = excluded.title,
      source_path = excluded.source_path,
      raw_text = excluded.raw_text,
      metadata = excluded.metadata
    returning id
  `;
  return rows[0].id;
}

/**
 * Chunk + embed `rawText` and (re)write the chunk rows for a document.
 * Idempotent: deletes existing chunks for the doc first.
 */
export async function indexChunks(
  documentId: string,
  docId: string,
  rawText: string,
  baseMetadata: Record<string, unknown>,
): Promise<number> {
  const sql = getSql();
  await sql`delete from chunks where document_id = ${documentId}`;

  const chunks = chunkText(rawText);
  if (chunks.length === 0) return 0;

  const embeddings = await embed(
    chunks.map((c) => c.content),
    "document",
  );

  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    const meta = { ...baseMetadata, heading: c.heading };
    await sql`
      insert into chunks (document_id, doc_id, chunk_index, content, embedding, metadata)
      values (${documentId}, ${docId}, ${c.index}, ${c.content},
              ${toVector(embeddings[i])}::vector, ${sql.json(meta as never)})
    `;
  }
  return chunks.length;
}

export interface ChunkHit {
  id: string;
  doc_id: string;
  chunk_index: number;
  content: string;
  metadata: Record<string, unknown>;
  similarity: number;
}

/** Semantic search over chunks (read path). Optionally restrict to doc_ids. */
export async function searchChunks(
  query: string,
  count = 8,
  filterDocIds?: string[],
): Promise<ChunkHit[]> {
  const sql = getSql();
  const emb = await embedOne(query, "query");
  const filter = filterDocIds && filterDocIds.length ? filterDocIds : null;
  const rows = await sql<ChunkHit[]>`
    select id, doc_id, chunk_index, content, metadata, similarity
    from match_chunks(${toVector(emb)}::vector, ${count}, ${filter})
  `;
  return rows;
}
