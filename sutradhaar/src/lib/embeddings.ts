/**
 * Voyage AI embeddings (REST). Voyage is the recommended embedding pairing for
 * Claude. voyage-3 → 1024 dims (matches the pgvector column + EMBEDDING_DIM).
 */
import { env } from "./env";
import { EMBEDDING_MODEL } from "./models";

const VOYAGE_URL = "https://api.voyageai.com/v1/embeddings";

/**
 * Embed a batch of texts. `inputType` should be "document" when embedding corpus
 * chunks and "query" when embedding a user question (Voyage optimises each).
 */
export async function embed(
  texts: string[],
  inputType: "document" | "query" = "document",
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const res = await fetch(VOYAGE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.voyageApiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: texts,
      model: EMBEDDING_MODEL,
      input_type: inputType,
    }),
  });
  if (!res.ok) {
    throw new Error(`Voyage embeddings error ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as { data: { embedding: number[] }[] };
  return json.data.map((d) => d.embedding);
}

/** Convenience: embed a single string. */
export async function embedOne(
  text: string,
  inputType: "document" | "query" = "query",
): Promise<number[]> {
  const [v] = await embed([text], inputType);
  return v;
}
