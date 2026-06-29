/**
 * Apply db/schema.sql to the Supabase Postgres (pgvector). Idempotent.
 *   pnpm db:push
 */
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { promises as fs } from "node:fs";
import path from "node:path";
import { getSql, closeSql } from "../src/lib/db";

async function main() {
  const schemaPath = path.resolve(process.cwd(), "db/schema.sql");
  const sqlText = await fs.readFile(schemaPath, "utf8");
  console.log(`Applying ${schemaPath} …`);
  await getSql().unsafe(sqlText);
  console.log("✓ Schema applied.");
  await closeSql();
}

main().catch(async (e) => {
  console.error(e);
  await closeSql().catch(() => {});
  process.exit(1);
});
