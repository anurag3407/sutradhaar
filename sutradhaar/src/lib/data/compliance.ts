/**
 * Quality & Regulatory Compliance Intelligence (Phase 4).
 *
 * A structured compliance register for CDU-1, each item linked to its governing
 * regulation and supporting records in the corpus. Status (overdue / due-soon /
 * compliant / open-gap) is computed against the current date, so the dashboard is
 * always live. Deterministic by design — "compliance gap detection accuracy" is
 * an explicit scoring criterion, so we don't want an LLM guessing dates.
 */

export type ComplianceCategory = "psv" | "pressure_vessel" | "licence" | "procedure" | "action";
export type ComplianceStatus = "overdue" | "due_soon" | "compliant" | "open_gap";

export interface ComplianceItem {
  id: string;
  title: string;
  equipmentTag: string;
  category: ComplianceCategory;
  requirement: string;
  regulationCodes: string[];
  severity: "high" | "medium" | "low";
  detail: string;
  sourceDocs: string[];
  /** statutory due date (ISO) for date-driven items */
  dueDate?: string;
  /** when the work was last performed (ISO) */
  lastDone?: string;
  /** interval in months (informational) */
  intervalMonths?: number;
  /** for open procedural/action gaps: when it was first raised */
  openSince?: string;
}

export const COMPLIANCE_ITEMS: ComplianceItem[] = [
  {
    id: "V-201-PSV",
    title: "V-201 statutory PSV pop-test & recertification",
    equipmentTag: "V-201",
    category: "psv",
    requirement: "Periodic PSV test (24-month interval), as-found/as-left within ±3% of set pressure, protection maintained during testing.",
    regulationCodes: ["OISD-STD-132", "FACTORY-ACT-1948"],
    severity: "high",
    detail:
      "Latest certificate PSV-CERT-2024-017 (tested 2024-02-08, as-left within band; spare PSV maintained protection during test). Next test due 2026-02-08. The prior 2023 cycle ran ~5 weeks late — recommend reviewing the interval to 18 months due to as-found drift, and tracking the next-due date with a 90-day advance alert.",
    sourceDocs: ["WO-2024-0501", "INSP-PSV-2023-021", "OISD-STD-132-excerpt", "FACTORY-ACT-excerpt"],
    lastDone: "2024-02-08",
    intervalMonths: 24,
    dueDate: "2026-02-08",
  },
  {
    id: "TK-402-PSV-4011",
    title: "TK-402 relief valve PSV-4011 certification",
    equipmentTag: "TK-402",
    category: "psv",
    requirement: "LPG storage relief valves to be periodically tested and certified; protection maintained.",
    regulationCodes: ["PESO-SMPV(U)", "OISD-STD-150"],
    severity: "high",
    detail:
      "One of the TK-402 relief valves, PSV-4011, has a certificate expiring 2025-06-30. It must be bench-tested and recertified before expiry to keep the mounded LPG vessel's overpressure protection valid.",
    sourceDocs: ["INSP-TK-2024-003", "PESO-SMPV-excerpt"],
    dueDate: "2025-06-30",
  },
  {
    id: "TK-402-PESO-LICENCE",
    title: "TK-402 PESO SMPV(U) licence renewal",
    equipmentTag: "TK-402",
    category: "licence",
    requirement: "Valid PESO licence for the static unfired LPG pressure vessel; file renewal ~90 days before expiry.",
    regulationCodes: ["PESO-SMPV(U)"],
    severity: "high",
    detail:
      "PESO licence for TK-402 is valid to 2026-09-30. Renewal should be filed about 90 days prior (≈2026-07-01) to avoid a lapse in the licence to store LPG.",
    sourceDocs: ["INSP-TK-2024-003", "PESO-SMPV-excerpt"],
    dueDate: "2026-07-01",
  },
  {
    id: "TK-402-EXT-EXAM",
    title: "TK-402 periodic external / statutory examination",
    equipmentTag: "TK-402",
    category: "pressure_vessel",
    requirement: "Periodic external examination of the mounded LPG vessel by a PESO-approved competent person.",
    regulationCodes: ["PESO-SMPV(U)", "OISD-STD-150"],
    severity: "medium",
    detail:
      "External + statutory examination completed 2024-11-12 (INSP-TK-2024-003): cathodic protection healthy, wall-thickness within limits. Next examination due 2026-11-12.",
    sourceDocs: ["INSP-TK-2024-003"],
    lastDone: "2024-11-12",
    intervalMonths: 24,
    dueDate: "2026-11-12",
  },
  {
    id: "SOP-OP-014-REVISION",
    title: "Revise SOP-OP-014 to capture the safe crude-changeover practice",
    equipmentTag: "P-101A",
    category: "procedure",
    requirement: "Operating procedures must capture the controls for known failure modes of safety-critical rotating equipment.",
    regulationCodes: ["OISD-STD-119"],
    severity: "high",
    detail:
      "SOP-OP-014 (Rev 3, 2018) describes only a generic changeover — it lacks an explicit slow, staged changeover and minimum-flow / suction-stabilisation step. That mitigating practice was held tacitly by R. K. Sharma (retired 2025) and never written down. The action has been open since the 2019 near-miss (NM-2019-014); the same mechanism recurred in 2024 (WO-2024-0312) and 2025 (WO-2025-0042).",
    sourceDocs: ["SOP-OP-014", "NM-2019-014", "WO-2025-0042", "OISD-STD-119-excerpt"],
    openSince: "2019-06-07",
  },
  {
    id: "LPG-FLANGE-MGMT",
    title: "Implement LPG-area flange-joint integrity management",
    equipmentTag: "P-401A",
    category: "action",
    requirement: "Defined flange-joint management (bolt torque, gasket control, inspection schedule) for LPG service.",
    regulationCodes: ["OISD-STD-150"],
    severity: "medium",
    detail:
      "There is no defined flange-inspection / bolt-torque schedule in the LPG area. Flagged after near-miss NM-2021-007 (flange leak on the P-401A discharge line reaching 20% LEL). Establish a flange-joint management programme.",
    sourceDocs: ["NM-2021-007", "OISD-STD-150-excerpt"],
    openSince: "2021-09-15",
  },
];

const DAY = 86_400_000;

export interface EnrichedItem extends ComplianceItem {
  status: ComplianceStatus;
  daysUntilDue: number | null; // negative = overdue
}

export function enrich(item: ComplianceItem, now: Date = new Date()): EnrichedItem {
  if (!item.dueDate) {
    return { ...item, status: "open_gap", daysUntilDue: null };
  }
  const due = new Date(item.dueDate + "T00:00:00Z").getTime();
  const days = Math.floor((due - now.getTime()) / DAY);
  const status: ComplianceStatus = days < 0 ? "overdue" : days <= 90 ? "due_soon" : "compliant";
  return { ...item, status, daysUntilDue: days };
}

const STATUS_ORDER: Record<ComplianceStatus, number> = { overdue: 0, due_soon: 1, open_gap: 2, compliant: 3 };

export function enrichAll(now: Date = new Date()): EnrichedItem[] {
  return COMPLIANCE_ITEMS.map((i) => enrich(i, now)).sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (a.severity < b.severity ? -1 : 1),
  );
}

export interface ComplianceSummary {
  total: number;
  overdue: number;
  dueSoon: number;
  openGaps: number;
  compliant: number;
  /** simple 0-100 health score */
  score: number;
}

export function summarize(now: Date = new Date()): ComplianceSummary {
  const all = COMPLIANCE_ITEMS.map((i) => enrich(i, now));
  const overdue = all.filter((i) => i.status === "overdue").length;
  const dueSoon = all.filter((i) => i.status === "due_soon").length;
  const openGaps = all.filter((i) => i.status === "open_gap").length;
  const compliant = all.filter((i) => i.status === "compliant").length;
  const score = Math.round((compliant / all.length) * 100 - overdue * 8 - openGaps * 5);
  return { total: all.length, overdue, dueSoon, openGaps, compliant, score: Math.max(0, Math.min(100, score)) };
}

export function itemsForTag(tag: string, now: Date = new Date()): EnrichedItem[] {
  const T = tag.trim().toUpperCase();
  return enrichAll(now).filter((i) => i.equipmentTag.toUpperCase() === T);
}
