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
  anthropicApiKey: () => required("ANTHROPIC_API_KEY"),
  voyageApiKey: () => required("VOYAGE_API_KEY"),
  neo4j: () => ({
    uri: required("NEO4J_URI"),
    username: required("NEO4J_USERNAME"),
    password: required("NEO4J_PASSWORD"),
  }),
  supabase: () => ({
    url: required("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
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
