/**
 * Deterministic failure/maintenance timeline for a piece of equipment, derived
 * from the corpus snapshot (no LLM). Powers the RCA visual — it works offline and
 * grounds the agent's narrative in a verifiable sequence of events.
 */
import { demoDocs } from "../demo";

export interface TimelineEvent {
  docId: string;
  docType: string;
  title: string;
  date: string; // ISO YYYY-MM-DD
  summary: string;
}

const EVENT_TYPES = new Set(["incident", "work_order", "inspection"]);

function firstDate(text: string): string {
  const m = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  return m ? m[1] : "";
}

/** First substantive line (skip headings, bold metadata rows, blanks). */
function summaryLine(text: string): string {
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l || l.startsWith("#") || l.startsWith(">") || l.startsWith("|")) continue;
    if (/^\*\*[^*]+:\*\*/.test(l)) continue; // **Field:** value metadata
    const clean = l.replace(/\*\*/g, "").replace(/^[-*]\s*/, "");
    if (clean.length > 40) return clean.slice(0, 200);
  }
  return "";
}

export function buildTimeline(tag: string): TimelineEvent[] {
  const T = tag.trim().toUpperCase();
  return demoDocs()
    .filter((d) => EVENT_TYPES.has(d.docType) && d.equipmentTags.map((t) => t.toUpperCase()).includes(T))
    .map((d) => ({
      docId: d.docId,
      docType: d.docType,
      title: d.title,
      date: firstDate(d.text),
      summary: summaryLine(d.text),
    }))
    .filter((e) => e.date)
    .sort((a, b) => a.date.localeCompare(b.date));
}
