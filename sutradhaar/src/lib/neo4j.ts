/**
 * Neo4j (AuraDB) driver + thin read/write helpers for the knowledge graph.
 */
import neo4j, { type Driver, type QueryResult } from "neo4j-driver";
import { env } from "./env";

let _driver: Driver | null = null;

export function getDriver(): Driver {
  if (!_driver) {
    const { uri, username, password } = env.neo4j();
    if (uri.includes("xxxxxx") || username.includes("xxxxxx")) {
      throw new Error("Neo4j is not configured (placeholder credentials).");
    }
    _driver = neo4j.driver(uri, neo4j.auth.basic(username, password), {
      disableLosslessIntegers: true, // return plain JS numbers, not Integer{}
    });
  }
  return _driver;
}

export async function runWrite(
  cypher: string,
  params: Record<string, unknown> = {},
): Promise<QueryResult> {
  const session = getDriver().session();
  try {
    return await session.executeWrite((tx) => tx.run(cypher, params));
  } finally {
    await session.close();
  }
}

export async function runRead(
  cypher: string,
  params: Record<string, unknown> = {},
): Promise<QueryResult> {
  const session = getDriver().session();
  try {
    return await session.executeRead((tx) => tx.run(cypher, params));
  } finally {
    await session.close();
  }
}

export async function closeDriver() {
  if (_driver) {
    await _driver.close();
    _driver = null;
  }
}
