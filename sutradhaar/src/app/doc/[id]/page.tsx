/**
 * Citation viewer — opens a source document with the cited passage and the
 * focused equipment tag highlighted in context (the "tap a citation → the P&ID
 * opens with P-101 highlighted" demo moment). Server-rendered.
 */
import Link from "next/link";
import { getDocView } from "@/lib/retrieve/doc-view";
import { renderMarkdown, highlightHtml } from "@/lib/markdown";

export const dynamic = "force-dynamic";

const DOCTYPE_LABEL: Record<string, string> = {
  work_order: "Work Order",
  inspection: "Inspection",
  pid: "P&ID",
  sop: "SOP",
  manual: "OEM Manual",
  incident: "Incident / Near-miss",
  regulation: "Regulation",
  register: "Equipment Register",
  overview: "Plant Overview",
  other: "Document",
};

function one(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

export default async function DocPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const focusTag = one(sp.tag).toUpperCase();
  const quote = one(sp.q);

  const doc = await getDocView(id);

  if (!doc) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-sm text-neutral-400">No document <span className="font-mono text-neutral-200">{id}</span> in the corpus.</p>
        <Link href="/graph" className="mt-3 inline-block text-sm text-sky-400 hover:underline">← Back to the knowledge graph</Link>
      </div>
    );
  }

  const genericTags = doc.equipmentTags.filter((t) => t.toUpperCase() !== focusTag);
  const html = highlightHtml(
    renderMarkdown(doc.text),
    [
      { tokens: focusTag ? [focusTag] : [], className: "tag-focus" },
      { tokens: genericTags, className: "tag" },
    ],
    quote,
  );

  const mentions = focusTag
    ? doc.text.split("\n").filter((l) => new RegExp(`(?<![A-Za-z0-9])${focusTag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9])`, "i").test(l)).slice(0, 4)
    : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-5">
      {/* header */}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href="/graph" className="text-neutral-400 hover:text-neutral-100">← Graph</Link>
        <span className="text-neutral-700">/</span>
        <Link href="/copilot" className="text-neutral-400 hover:text-neutral-100">Copilot</Link>
        <span className="ml-auto rounded bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-violet-300 ring-1 ring-violet-500/30">
          {DOCTYPE_LABEL[doc.docType] ?? doc.docType}
        </span>
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${doc.source === "live" ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30" : "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"}`}>
          {doc.source === "live" ? "live" : "demo"}
        </span>
      </div>

      <div className="mb-1 flex items-center gap-2">
        <h1 className="text-lg font-semibold tracking-tight text-neutral-50">{doc.title}</h1>
      </div>
      <p className="mb-4 font-mono text-xs text-neutral-500">{doc.docId}</p>

      {/* entity chips */}
      {(doc.equipmentTags.length > 0 || doc.regulationCodes.length > 0) && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {doc.equipmentTags.map((t) => (
            <Link key={t} href={`/doc/${doc.docId}?tag=${encodeURIComponent(t)}`}
              className={`rounded px-2 py-0.5 text-[11px] font-medium ring-1 ${t.toUpperCase() === focusTag ? "bg-amber-400/20 text-amber-200 ring-amber-400/40" : "bg-sky-500/10 text-sky-300 ring-sky-500/30"}`}>
              {t}
            </Link>
          ))}
          {doc.regulationCodes.map((c) => (
            <span key={c} className="rounded bg-pink-500/10 px-2 py-0.5 text-[11px] font-medium text-pink-300 ring-1 ring-pink-500/30">{c}</span>
          ))}
        </div>
      )}

      {/* focused-reference callout */}
      {focusTag && mentions.length > 0 && (
        <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-amber-300/80">
            {focusTag} appears here
          </p>
          <ul className="space-y-1">
            {mentions.map((m, i) => (
              <li key={i} className="text-xs leading-relaxed text-neutral-300">…{m.trim().replace(/^[#>*\-\s]+/, "").slice(0, 180)}…</li>
            ))}
          </ul>
        </div>
      )}

      {/* rendered document */}
      <article className="doc-prose rounded-xl border border-neutral-800 bg-neutral-900/40 p-5" dangerouslySetInnerHTML={{ __html: html }} />

      <div className="mt-4 text-center">
        <Link href={`/graph${focusTag || doc.equipmentTags[0] ? `?focus=${encodeURIComponent(focusTag || doc.equipmentTags[0])}` : ""}`} className="text-xs text-sky-400 hover:underline">
          Explore connections in the knowledge graph →
        </Link>
      </div>
    </div>
  );
}
