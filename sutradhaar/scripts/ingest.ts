/**
 * Ingest the whole demo corpus into pgvector + Neo4j.
 *
 *   pnpm ingest            # idempotent upsert (safe to re-run)
 *   pnpm ingest --fresh    # wipe graph + documents/chunks first, then ingest
 *
 * Requires .env.local with ANTHROPIC_API_KEY, VOYAGE_API_KEY, NEO4J_*, DATABASE_URL.
 */
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "../src/lib/env";
import { ingestFile, type IngestStats } from "../src/lib/ingest/pipeline";
import { ensureConstraints, clearGraph } from "../src/lib/ingest/graph";
import { closeDriver } from "../src/lib/neo4j";
import { getSql, closeSql } from "../src/lib/db";

const EXTS = new Set([".md", ".json", ".txt", ".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif"]);

async function listFiles(dir: string): Promise<string[]> {
  const rel = await fs.readdir(dir, { recursive: true });
  const out: string[] = [];
  for (const r of rel as string[]) {
    const full = path.join(dir, r);
    if (!EXTS.has(path.extname(full).toLowerCase())) continue;
    const st = await fs.stat(full);
    if (st.isFile()) out.push(full);
  }
  return out.sort();
}

async function main() {
  const fresh = process.argv.includes("--fresh");
  const corpusDir = path.resolve(process.cwd(), env.corpusDir());
  console.log(`Corpus: ${corpusDir}`);

  const files = await listFiles(corpusDir);
  if (files.length === 0) {
    console.error("No documents found. Check CORPUS_DIR.");
    process.exit(1);
  }
  console.log(`Found ${files.length} documents.\n`);

  await ensureConstraints();
  if (fresh) {
    console.log("--fresh: clearing graph + vector store…");
    await clearGraph();
    await getSql()`truncate documents cascade`;
  }

  const totals = { docs: 0, equipment: 0, relationships: 0, chunks: 0, cost: 0 };
  const failures: string[] = [];

  for (const file of files) {
    const name = path.relative(corpusDir, file);
    try {
      const s: IngestStats = await ingestFile(file);
      totals.docs++;
      totals.equipment += s.equipment;
      totals.relationships += s.relationships;
      totals.chunks += s.chunks;
      totals.cost += s.costUSD;
      console.log(
        `✓ ${name.padEnd(40)} ${s.docType.padEnd(11)} ` +
          `eq=${s.equipment} reg=${s.regulations} rel=${s.relationships} ch=${s.chunks} $${s.costUSD.toFixed(4)}`,
      );
    } catch (err) {
      failures.push(name);
      console.error(`✗ ${name}: ${(err as Error).message}`);
    }
  }

  console.log(
    `\nDone. ${totals.docs}/${files.length} docs · ${totals.equipment} equipment mentions · ` +
      `${totals.relationships} relationships · ${totals.chunks} chunks · ~$${totals.cost.toFixed(3)} extraction cost.`,
  );
  if (failures.length) console.log(`Failed: ${failures.join(", ")}`);

  await closeDriver();
  await closeSql();
}

main().catch(async (e) => {
  console.error(e);
  await closeDriver().catch(() => {});
  await closeSql().catch(() => {});
  process.exit(1);
});
