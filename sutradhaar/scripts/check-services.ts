/**
 * Ping every backend so you can confirm .env.local is correct before ingesting.
 *   pnpm check
 */
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { getAnthropic } from "../src/lib/anthropic";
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
  await check("Anthropic", async () => {
    const models = await getAnthropic().models.list();
    return `ok (${models.data.length} models visible)`;
  });
  await check("Voyage", async () => {
    const v = await embedOne("ping", "query");
    return `ok (embedding dim ${v.length})`;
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
