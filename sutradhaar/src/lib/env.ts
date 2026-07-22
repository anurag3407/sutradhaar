/**
 * Tiny typed env accessor. Throws a clear error if a required var is missing
 * at the point of use (so the app boots even before every service is wired up).
 */
function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        `Copy .env.example to .env.local and fill it in.`,
    );
  }
  return v;
}

function optional(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const env = {
  aiProvider: () => ({
    apiKey: optional("AI_PROVIDER_API_KEY", optional("ANTHROPIC_API_KEY")),
    baseUrl: optional("AI_PROVIDER_BASE_URL", "https://router.bynara.id/v1"),
    model: optional("AI_MODEL", "grok-4.5"),
  }),
  anthropicApiKey: () => optional("ANTHROPIC_API_KEY", optional("AI_PROVIDER_API_KEY")),
  embeddingsProvider: () => ({
    provider: optional("EMBEDDING_PROVIDER", process.env.COHERE_API_KEY ? "cohere" : "voyage"),
    cohereApiKey: optional("COHERE_API_KEY"),
    voyageApiKey: optional("VOYAGE_API_KEY"),
    model: optional("EMBEDDING_MODEL"),
  }),
  voyageApiKey: () => optional("VOYAGE_API_KEY"),
  neo4j: () => ({
    uri: required("NEO4J_URI"),
    username: required("NEO4J_USERNAME"),
    password: required("NEO4J_PASSWORD"),
  }),
  supabase: () => ({
    url: required("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: optional("NEXT_PUBLIC_SUPABASE_ANON_KEY", optional("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")),
    serviceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY"),
  }),
  databaseUrl: () => required("DATABASE_URL"),
  inngest: () => ({
    eventKey: optional("INNGEST_EVENT_KEY"),
    signingKey: optional("INNGEST_SIGNING_KEY"),
  }),
  corpusDir: () => optional("CORPUS_DIR", "../data/corpus"),
  benchmarkDir: () => optional("BENCHMARK_DIR", "../data/benchmark"),
} as const;
