/**
 * Build a deterministic demo snapshot of the knowledge graph + source documents
 * from the fictional-plant corpus — WITHOUT any LLM calls or external services.
 *
 *   pnpm snapshot
 *
 * Output: src/lib/demo/snapshot.json
 *
 * Why this exists: the live system builds the graph in Neo4j and the doc store in
 * Supabase via LLM extraction at ingest time. That requires four paid/cloud
 * services. For the demo (and for offline rendering of the graph explorer, the
 * citation viewer, the compliance + eval dashboards) we derive an equivalent
 * graph deterministically from the structured equipment register + a tag scan of
 * every document. The result is close to what ingestion produces, but reproducible
 * and free. The app uses live data when configured and falls back to this.
 */
import { promises as fs } from "node:fs";
import path from "node:path";

/* ── snapshot shape (mirrored by src/lib/demo/index.ts) ─────────────────────── */
type NodeType = "equipment" | "document" | "regulation" | "person" | "parameter";

interface SnapNode {
  id: string;
  label: string;
  type: NodeType;
  name?: string;
  docType?: string;
  criticality?: string;
  value?: string;
  unit?: string;
  subtitle?: string;
}
interface SnapEdge {
  source: string;
  target: string;
  type: string; // MENTIONS | PROTECTS | STANDBY_OF | FEEDS | REFERENCES | INVOLVES | HAS_PARAMETER
}
interface SnapDoc {
  docId: string;
  docType: string;
  title: string;
  text: string;
  equipmentTags: string[];
  regulationCodes: string[];
  persons: string[];
  path: string;
}

const FOLDER_DOCTYPE: Record<string, string> = {
  pids: "pid",
  "work-orders": "work_order",
  inspections: "inspection",
  incidents: "incident",
  sops: "sop",
  manuals: "manual",
  regulations: "regulation",
};

/** Regulation doc-id → canonical code + title. */
const REGS: Record<string, { code: string; title: string }> = {
  "OISD-STD-132-excerpt": { code: "OISD-STD-132", title: "Inspection of Pressure Relieving Devices" },
  "OISD-STD-119-excerpt": { code: "OISD-STD-119", title: "Inspection/Maintenance of Rotating Equipment" },
  "OISD-STD-150-excerpt": { code: "OISD-STD-150", title: "LPG Storage & Handling" },
  "PESO-SMPV-excerpt": { code: "PESO-SMPV(U)", title: "PESO SMPV(U) Rules — Pressurised LPG Storage" },
  "FACTORY-ACT-excerpt": { code: "FACTORY-ACT-1948", title: "The Factories Act, 1948 — Pressure Plant" },
};

/** Phrases that imply a regulation reference inside any document. */
const REG_PHRASES: { re: RegExp; code: string }[] = [
  { re: /OISD[-\s]?STD[-\s]?132/i, code: "OISD-STD-132" },
  { re: /OISD[-\s]?STD[-\s]?119/i, code: "OISD-STD-119" },
  { re: /OISD[-\s]?STD[-\s]?150/i, code: "OISD-STD-150" },
  { re: /PESO|SMPV/i, code: "PESO-SMPV(U)" },
  { re: /Factory\s+Act|Factories\s+Act/i, code: "FACTORY-ACT-1948" },
];

/** Curated process-flow edges (accurate to the corpus; makes the graph tell the
 *  crude/LPG story that pure tag-scanning can't infer). */
const FLOW: [string, string][] = [
  ["TK-401", "P-101A"],
  ["TK-401", "P-101B"],
  ["P-101A", "E-101"],
  ["P-101B", "E-101"],
  ["E-101", "F-101"],
  ["F-101", "C-301"],
  ["C-301", "E-201"],
  ["E-201", "V-101"],
  ["V-101", "P-201A"],
  ["P-201A", "C-301"],
  ["TK-402", "K-501"],
  ["TK-402", "P-401A"],
];

/** Key parameters worth showing as graph nodes (drawn from the register). */
const PARAMS: { tag: string; name: string; value: string; unit: string }[] = [
  { tag: "V-201", name: "set pressure", value: "3.85", unit: "barg" },
  { tag: "C-301", name: "design pressure", value: "3.5", unit: "barg" },
  { tag: "P-101A", name: "rated flow", value: "410", unit: "m³/h" },
  { tag: "P-101A", name: "min continuous flow", value: "120", unit: "m³/h" },
  { tag: "TK-402", name: "design pressure", value: "17.5", unit: "barg" },
  { tag: "K-501", name: "design pressure", value: "18", unit: "barg" },
];

interface RegisterEquip {
  tag: string;
  name: string;
  type: string;
  criticality?: string;
  protects?: string;
  protectedBy?: string;
  standbyOf?: string | null;
  parentSystem?: string;
}
interface Register {
  plant: Record<string, unknown>;
  equipment: RegisterEquip[];
  personnel: { name: string; role: string }[];
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/** word-boundary match for a tag/name token that may contain hyphens/dots. */
function mentions(text: string, token: string): boolean {
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRe(token)}(?![A-Za-z0-9])`);
  return re.test(text);
}
function firstHeading(md: string, fallback: string): string {
  const m = md.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : fallback;
}

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (/\.(md|json)$/.test(entry.name)) out.push(full);
  }
  return out.sort();
}

async function main() {
  const corpusDir = path.resolve(process.cwd(), "../data/corpus");
  const registerPath = path.join(corpusDir, "equipment-register.json");
  const register = JSON.parse(await fs.readFile(registerPath, "utf8")) as Register;

  const nodes = new Map<string, SnapNode>();
  const edgeKey = new Set<string>();
  const edges: SnapEdge[] = [];
  const docs: SnapDoc[] = [];

  const addNode = (n: SnapNode) => {
    if (!nodes.has(n.id)) nodes.set(n.id, n);
  };
  const addEdge = (source: string, target: string, type: string) => {
    if (source === target) return;
    const k = `${source}|${type}|${target}`;
    if (edgeKey.has(k)) return;
    edgeKey.add(k);
    edges.push({ source, target, type });
  };

  // 1) Equipment nodes (+ typed equipment↔equipment edges) from the register.
  const tags = register.equipment.map((e) => e.tag);
  for (const e of register.equipment) {
    addNode({
      id: e.tag,
      label: e.tag,
      type: "equipment",
      name: e.name,
      criticality: e.criticality,
      subtitle: e.type,
    });
  }
  for (const e of register.equipment) {
    if (e.protects) addEdge(e.tag, e.protects, "PROTECTS");
    if (e.protectedBy) addEdge(e.protectedBy, e.tag, "PROTECTS");
    if (e.standbyOf) addEdge(e.tag, e.standbyOf, "STANDBY_OF");
  }
  for (const [a, b] of FLOW) {
    if (nodes.has(a) && nodes.has(b)) addEdge(a, b, "FEEDS");
  }

  // 2) Person nodes.
  for (const p of register.personnel) {
    addNode({ id: p.name, label: p.name, type: "person", subtitle: p.role });
  }

  // 3) Regulation nodes.
  for (const { code, title } of Object.values(REGS)) {
    addNode({ id: code, label: code, type: "regulation", subtitle: title });
  }

  // 4) Parameter nodes (+ HAS_PARAMETER edges).
  for (const p of PARAMS) {
    if (!nodes.has(p.tag)) continue;
    const id = `${p.tag} · ${p.name}`;
    addNode({
      id,
      label: `${p.value} ${p.unit}`,
      type: "parameter",
      name: p.name,
      value: p.value,
      unit: p.unit,
      subtitle: `${p.tag} ${p.name}`,
    });
    addEdge(p.tag, id, "HAS_PARAMETER");
  }

  // 5) The equipment register itself as a document node.
  addNode({ id: "equipment-register", label: "equipment-register", type: "document", docType: "register", subtitle: "CDU-1 Equipment Register" });
  docs.push({
    docId: "equipment-register",
    docType: "register",
    title: "Meghana CDU-1 — Master Equipment Register",
    text: await fs.readFile(registerPath, "utf8"),
    equipmentTags: tags,
    regulationCodes: [],
    persons: register.personnel.map((p) => p.name),
    path: "equipment-register.json",
  });
  for (const t of tags) addEdge("equipment-register", t, "MENTIONS");
  for (const p of register.personnel) addEdge("equipment-register", p.name, "INVOLVES");

  // 6) Every markdown document → doc node + MENTIONS/REFERENCES/INVOLVES edges.
  const files = await walk(corpusDir);
  for (const file of files) {
    if (file.endsWith(".json")) continue; // register handled above
    const rel = path.relative(corpusDir, file);
    const folder = rel.includes(path.sep) ? rel.split(path.sep)[0] : "";
    const docId = path.basename(file).replace(/\.md$/, "");
    const text = await fs.readFile(file, "utf8");
    const isReg = folder === "regulations";
    const docType = isReg ? "regulation" : FOLDER_DOCTYPE[folder] ?? (docId === "plant-overview" ? "overview" : "other");

    // Regulation docs are represented by their regulation node (avoid a duplicate
    // doc node for the same thing) but still get a doc entry for the viewer.
    const title = firstHeading(text, docId);

    const docTags = tags.filter((t) => mentions(text, t));
    const docPersons = register.personnel.map((p) => p.name).filter((n) => mentions(text, n));
    const regCodes = [...new Set(REG_PHRASES.filter((r) => r.re.test(text)).map((r) => r.code))];

    if (isReg) {
      const meta = REGS[docId];
      const code = meta?.code ?? docId;
      // ensure node exists (already added in step 3 for known regs)
      addNode({ id: code, label: code, type: "regulation", subtitle: meta?.title ?? title });
      for (const t of docTags) addEdge(code, t, "MENTIONS");
    } else {
      addNode({ id: docId, label: docId, type: "document", docType, subtitle: title });
      for (const t of docTags) addEdge(docId, t, "MENTIONS");
      for (const n of docPersons) addEdge(docId, n, "INVOLVES");
      for (const c of regCodes) addEdge(docId, c, "REFERENCES");
    }

    docs.push({
      docId,
      docType,
      title,
      text,
      equipmentTags: docTags,
      regulationCodes: regCodes,
      persons: docPersons,
      path: rel,
    });
  }

  const nodeList = [...nodes.values()];
  const counts = {
    equipment: nodeList.filter((n) => n.type === "equipment").length,
    documents: nodeList.filter((n) => n.type === "document").length + Object.keys(REGS).length, // regs are documents too
    regulations: nodeList.filter((n) => n.type === "regulation").length,
    persons: nodeList.filter((n) => n.type === "person").length,
    parameters: nodeList.filter((n) => n.type === "parameter").length,
    relationships: edges.length,
  };

  const snapshot = {
    plant: register.plant,
    generatedBy: "scripts/build-snapshot.ts (deterministic, no LLM)",
    stats: counts,
    nodes: nodeList,
    edges,
    docs,
  };

  const outDir = path.resolve(process.cwd(), "src/lib/demo");
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, "snapshot.json");
  await fs.writeFile(outPath, JSON.stringify(snapshot, null, 2));

  console.log(`Snapshot written → ${path.relative(process.cwd(), outPath)}`);
  console.log(
    `  ${counts.equipment} equipment · ${docs.length} documents · ${counts.regulations} regulations · ` +
      `${counts.persons} persons · ${counts.parameters} parameters · ${edges.length} relationships`,
  );
  // Surface the densest node (should be P-101A) as a sanity check.
  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  const top = [...degree.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  console.log("  Most-connected:", top.map(([id, d]) => `${id}(${d})`).join(", "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
