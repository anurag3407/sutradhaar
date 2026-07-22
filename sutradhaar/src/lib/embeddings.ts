/**
 * Multi-provider embeddings (Cohere / Voyage AI).
 * Both default to 1024 dimensions matching the pgvector column + EMBEDDING_DIM.
 */
import { env } from "./env";
import { getEmbeddingModel } from "./models";

const VOYAGE_URL = "https://api.voyageai.com/v1/embeddings";
const COHERE_URL = "https://api.cohere.com/v2/embed";

async function embedCohere(
  texts: string[],
  inputType: "document" | "query",
  apiKey: string,
  model: string,
): Promise<number[][]> {
  if (!apiKey || apiKey.includes("your-cohere")) {
    throw new Error("Cohere API key is unconfigured.");
  }
  const cohereInputType = inputType === "document" ? "search_document" : "search_query";
  const res = await fetch(COHERE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      texts,
      model,
      input_type: cohereInputType,
      embedding_types: ["float"],
    }),
  });
  if (!res.ok) {
    throw new Error(`Cohere embeddings error ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as { embeddings?: { float?: number[][] }; embeddings_by_type?: { float?: number[][] } };
  const list = json.embeddings?.float ?? json.embeddings_by_type?.float;
  if (!list) {
    throw new Error("Invalid Cohere embeddings response format.");
  }
  return list;
}

async function embedVoyage(
  texts: string[],
  inputType: "document" | "query",
  apiKey: string,
  model: string,
): Promise<number[][]> {
  if (!apiKey || apiKey.includes("pa-...")) {
    throw new Error("Voyage API key is unconfigured.");
  }
  const res = await fetch(VOYAGE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: texts,
      model,
      input_type: inputType,
    }),
  });
  if (!res.ok) {
    throw new Error(`Voyage embeddings error ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as { data: { embedding: number[] }[] };
  return json.data.map((d) => d.embedding);
}

/**
 * Embed a batch of texts.
 */
export async function embed(
  texts: string[],
  inputType: "document" | "query" = "document",
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const config = env.embeddingsProvider();
  const defaultModel = config.provider === "cohere" || (!config.voyageApiKey && config.cohereApiKey) ? "embed-english-v3.0" : "voyage-3";
  const modelName = config.model || getEmbeddingModel() || defaultModel;
  if (config.provider === "cohere" || (!config.voyageApiKey && config.cohereApiKey)) {
    return embedCohere(texts, inputType, config.cohereApiKey ?? "", modelName);
  }
  return embedVoyage(texts, inputType, config.voyageApiKey ?? "", modelName);
}

/** Convenience: embed a single string. */
export async function embedOne(
  text: string,
  inputType: "document" | "query" = "query",
): Promise<number[]> {
  const [v] = await embed([text], inputType);
  return v;
}
