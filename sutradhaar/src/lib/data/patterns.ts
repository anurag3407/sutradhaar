/**
 * Systemic-pattern detection for the Lessons-Learned engine (Phase 5).
 *
 * Deterministically mines the corpus for recurring failure mechanisms that no
 * single review would connect: equipment that appears across multiple incidents /
 * work orders over time, tied to an unclosed corrective action. Works offline;
 * the agent then writes the proactive warning on top of these signals.
 */
import { demoDocs } from "../demo";
import { COMPLIANCE_ITEMS } from "./compliance";

export interface PatternEvent {
  docId: string;
  docType: string;
  date: string;
}
export interface SystemicPattern {
  tag: string;
  equipmentName?: string;
  title: string;
  events: PatternEvent[];
  count: number;
  span: string; // "2019–2025"
  openAction?: { title: string; openSince?: string };
  severity: "high" | "medium";
  insight: string;
}

const EVENT_TYPES = new Set(["incident", "work_order"]);

function firstDate(text: string): string {
  const m = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  return m ? m[1] : "";
}

export function detectPatterns(): SystemicPattern[] {
  const docs = demoDocs();
  // tag → event docs
  const byTag = new Map<string, PatternEvent[]>();
  const nameByTag = new Map<string, string>();

  for (const d of docs) {
    if (!EVENT_TYPES.has(d.docType)) continue;
    const date = firstDate(d.text);
    if (!date) continue;
    for (const tag of d.equipmentTags) {
      const T = tag.toUpperCase();
      if (!byTag.has(T)) byTag.set(T, []);
      byTag.get(T)!.push({ docId: d.docId, docType: d.docType, date });
    }
  }

  const patterns: SystemicPattern[] = [];
  for (const [tag, events] of byTag) {
    if (events.length < 2) continue; // recurrence = systemic signal
    events.sort((a, b) => a.date.localeCompare(b.date));
    const years = events.map((e) => e.date.slice(0, 4));
    const span = years[0] === years[years.length - 1] ? years[0] : `${years[0]}–${years[years.length - 1]}`;
    const incidents = events.filter((e) => e.docType === "incident").length;

    const open = COMPLIANCE_ITEMS.find(
      (c) => c.equipmentTag.toUpperCase() === tag && (c.category === "procedure" || c.category === "action"),
    );

    const insightParts = [
      `${events.length} linked events on ${tag} spanning ${span}`,
      incidents > 0 ? `including ${incidents} incident/near-miss` : "",
      open ? `with an unclosed corrective action (${open.title})` : "",
    ].filter(Boolean);

    patterns.push({
      tag,
      equipmentName: nameByTag.get(tag),
      title: `Recurring failure pattern on ${tag}`,
      events,
      count: events.length,
      span,
      openAction: open ? { title: open.title, openSince: open.openSince } : undefined,
      severity: incidents > 0 && open ? "high" : "medium",
      insight: insightParts.join(", ") + ".",
    });
  }

  // strongest first: high severity, then most events
  return patterns.sort((a, b) => (a.severity === b.severity ? b.count - a.count : a.severity === "high" ? -1 : 1));
}
