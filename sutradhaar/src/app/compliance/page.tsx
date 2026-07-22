/**
 * Compliance dashboard — maps regulatory requirements against current equipment
 * state + inspection records, flags gaps with live status, and links straight to
 * an auto-generated audit evidence pack. Deterministic (date-aware).
 */
import Link from "next/link";
import { enrichAll, summarize, type EnrichedItem, type ComplianceStatus } from "@/lib/data/compliance";

export const dynamic = "force-dynamic";

const STATUS_META: Record<ComplianceStatus, { label: string; cls: string }> = {
  overdue: { label: "Overdue", cls: "bg-red-500/20 text-red-300 ring-1 ring-red-500/40" },
  due_soon: { label: "Due soon", cls: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40" },
  open_gap: { label: "Open gap", cls: "bg-orange-500/20 text-orange-300 ring-1 ring-orange-500/40" },
  compliant: { label: "Compliant", cls: "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40" },
};

function timing(i: EnrichedItem): string {
  if (i.status === "open_gap") return i.openSince ? `open since ${i.openSince}` : "open action";
  if (i.daysUntilDue === null) return "";
  if (i.daysUntilDue < 0) return `${-i.daysUntilDue} days overdue · was due ${i.dueDate}`;
  return `due in ${i.daysUntilDue} days · ${i.dueDate}`;
}

export default function CompliancePage() {
  const items = enrichAll();
  const s = summarize();

  const cards = [
    { label: "Overdue", value: s.overdue, cls: "text-red-300" },
    { label: "Due ≤ 90 days", value: s.dueSoon, cls: "text-amber-300" },
    { label: "Open gaps", value: s.openGaps, cls: "text-orange-300" },
    { label: "Compliant", value: s.compliant, cls: "text-emerald-300" },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href="/copilot" className="text-neutral-400 hover:text-neutral-100">← Copilot</Link>
        <span className="font-semibold tracking-tight">Compliance</span>
        <span className="rounded bg-pink-500/15 px-1.5 py-0.5 text-[10px] font-medium text-pink-300 ring-1 ring-pink-500/30">OISD · PESO · Factory Act</span>
      </div>
      <p className="mb-4 text-sm text-neutral-400">Regulatory requirements mapped against current equipment state and inspection records. Status is computed live against today&apos;s date.</p>

      {/* summary */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
            <div className={`text-2xl font-semibold ${c.cls}`}>{c.value}</div>
            <div className="text-[11px] text-neutral-400">{c.label}</div>
          </div>
        ))}
      </div>

      {/* items */}
      <div className="space-y-3">
        {items.map((i) => {
          const sm = STATUS_META[i.status];
          return (
            <div key={i.id} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${sm.cls}`}>{sm.label}</span>
                <span className="font-medium text-neutral-100">{i.title}</span>
                <Link href={`/doc/${i.sourceDocs[0]}?tag=${encodeURIComponent(i.equipmentTag)}`} className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-300 ring-1 ring-sky-500/30 hover:bg-sky-500/20">
                  {i.equipmentTag}
                </Link>
                <span className="ml-auto text-[11px] text-neutral-500">{timing(i)}</span>
              </div>

              <p className="mt-2 text-sm leading-relaxed text-neutral-300">{i.detail}</p>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wide text-neutral-600">requirement:</span>
                {i.regulationCodes.map((c) => (
                  <span key={c} className="rounded bg-pink-500/10 px-1.5 py-0.5 text-[10px] font-medium text-pink-300 ring-1 ring-pink-500/30">{c}</span>
                ))}
                <span className="mx-1 text-neutral-700">·</span>
                <span className="text-[10px] uppercase tracking-wide text-neutral-600">records:</span>
                {i.sourceDocs.map((d) => (
                  <Link key={d} href={`/doc/${d}?tag=${encodeURIComponent(i.equipmentTag)}`} className="rounded border border-neutral-700 bg-neutral-800/60 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:border-sky-600">{d}</Link>
                ))}
                <Link href={`/evidence/${encodeURIComponent(i.equipmentTag)}`} className="ml-auto rounded-lg bg-pink-600/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-pink-600">
                  Evidence pack →
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
