/**
 * Postgres client (porsager `postgres`) for pgvector reads/writes.
 * Used by the ingestion pipeline and the vector-search read path.
 */
import postgres from "postgres";
import { env } from "./env";

let _sql: ReturnType<typeof postgres> | null = null;

export function getSql() {
  if (!_sql) {
    const url = env.databaseUrl();
    if (url.includes("xxxxxx") || url.includes("your-password")) {
      throw new Error("Database URL is unconfigured (placeholder credentials).");
    }
    _sql = postgres(url, {
      // Supabase requires SSL; `prepare:false` keeps us compatible with the
      // transaction pooler (pgbouncer) as well as the direct connection.
      ssl: "require",
      prepare: false,
      max: 5,
    });
  }
  return _sql;
}

/** Format a number[] as a pgvector literal: '[0.1,0.2,...]'. */
export function toVector(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}

export async function closeSql() {
  if (_sql) {
    await _sql.end({ timeout: 5 });
    _sql = null;
  }
}
