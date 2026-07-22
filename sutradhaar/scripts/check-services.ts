/**
 * Ping every backend so you can confirm .env.local is correct before ingesting.
 *   pnpm check
 */
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { listModels, getAIProviderConfig } from "../src/lib/ai";
import { embedOne } from "../src/lib/embeddings";
import { runRead, closeDriver } from "../src/lib/neo4j";
import { getSql, closeSql } from "../src/lib/db";

async function check(name: string, fn: () => Promise<string>) {
  try {
    const detail = await fn();
    console.log(`✓ ${name.padEnd(12)} ${detail}`);
  } catch (e) {
    console.log(`✗ ${name.padEnd(12)} ${(e as Error).message}`);
  }
}

async function main() {
  await check("AI Provider", async () => {
    const config = getAIProviderConfig();
    const models = await listModels();
    return `ok (${config.model} @ ${config.baseUrl}, ${models.length} models visible)`;
  });
  await check("Embeddings", async () => {
    const v = await embedOne("ping", "query");
    return `ok (dim ${v.length})`;
  });
  await check("Neo4j", async () => {
    const r = await runRead("RETURN 1 AS ok");
    return `ok (${r.records[0].get("ok")})`;
  });
  await check("Postgres", async () => {
    const r = await getSql()`select count(*)::int as docs from documents`;
    return `ok (${r[0].docs} documents)`;
  });

  await closeDriver().catch(() => {});
  await closeSql().catch(() => {});
}

main();
