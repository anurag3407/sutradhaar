"use client";

/**
 * Expert-Knowledge Capture — the knowledge-cliff hook. An interview transcript
 * from a retiring expert becomes structured, durable knowledge: practices, a
 * paste-ready SOP addition, and graph additions. "Before Mr. Sharma left, we
 * captured 30 years of his knowledge."
 */
import { useState } from "react";
import Link from "next/link";

interface Practice { title: string; equipmentTags: string[]; practice: string; rationale: string; preventsFailure: string; fillsGap: string }
interface GraphAddition { from: string; type: string; to: string; note: string }
interface CaptureResult {
  summary: string; expert: string; practices: Practice[];
  proposedSopAddition: { sop: string; section: string; text: string };
  graphAdditions: GraphAddition[];
}

const DEMO_TRANSCRIPT = `Interview with R. K. Sharma, Senior Rotating Equipment Engineer (retiring after 30 years on CDU-1).

"The thing nobody writes down about P-101A is the crude tank changeover. You cannot just swap TK-401 over quickly — if you sequence those suction valves fast, the suction pressure dips and the pump runs dry for a second. That's what killed the seal in 2019. I always did it slow, staged, and I confirmed the minimum-flow recycle was open before and during the changeover, watching PT-1011 stay above the trip. At night especially, take your time. The procedure SOP-OP-014 never had this step. If suction looks shaky, switch to P-101B rather than push it."`;

const EXAMPLE: CaptureResult = {
  expert: "R. K. Sharma — Senior Rotating Equipment Engineer (retiring, 30 yrs CDU-1)",
  summary:
    "Captured the tacit practice for safely changing over the crude charge pump P-101A during tank changeover: go slow and staged, confirm minimum-flow recycle is open, and keep suction pressure above the low-low trip — the knowledge that prevented the 2019 seal failure and was never written into SOP-OP-014.",
  practices: [
    {
      title: "Slow, staged crude-tank changeover on P-101A",
      equipmentTags: ["P-101A", "TK-401", "PT-1011"],
      practice:
        "When changing over crude feed tanks, sequence the suction valves slowly and in stages; confirm the minimum-flow recycle is open before and during the changeover and watch PT-1011 stay above the PSLL-1011 trip. Take extra time on night shift.",
      rationale:
        "Rapid valve sequencing causes a transient suction-pressure dip that briefly starves the pump, leading to dry-running and mechanical-seal failure.",
      preventsFailure: "Dry-running seal failure / low-low suction trip (and the associated hydrocarbon-release risk).",
      fillsGap: "SOP-OP-014 (Rev 3, 2018) has only a generic changeover with no slow-changeover or minimum-flow step.",
    },
    {
      title: "Switch to standby rather than push a shaky suction",
      equipmentTags: ["P-101A", "P-101B"],
      practice: "If suction pressure looks unstable during changeover, switch to standby P-101B instead of continuing to run P-101A.",
      rationale: "Avoids repeated low-suction excursions that fatigue the seal and trip the pump.",
      preventsFailure: "Repeated PSLL-1011 trips and seal distress.",
      fillsGap: "Not captured in SOP-OP-014.",
    },
  ],
  proposedSopAddition: {
    sop: "SOP-OP-014",
    section: "New §4.3 — Crude tank changeover (slow-changeover sequence)",
    text:
      "Perform crude tank changeover slowly and in stages. Before starting, confirm the minimum-flow recirculation valve is open. Sequence the TK-401 suction valves gradually while monitoring suction pressure PT-1011; it must remain above the PSLL-1011 low-low trip (0.30 barg) throughout. Do not allow a rapid suction-pressure transient. On night shift, allow extra time. If suction pressure becomes unstable, change over to the standby pump P-101B rather than continue running P-101A.",
  },
  graphAdditions: [
    { from: "P-101A", type: "REQUIRES", to: "Slow staged changeover", note: "tacit practice from R. K. Sharma" },
    { from: "Slow staged changeover", type: "PREVENTS", to: "NM-2019-014 seal failure", note: "dry-running during suction transient" },
    { from: "SOP-OP-014", type: "GAINS_STEP", to: "Minimum-flow confirmation", note: "fills the documented procedure gap" },
    { from: "R. K. Sharma", type: "CONTRIBUTED", to: "P-101A changeover knowledge", note: "expert knowledge retained" },
  ],
};

export default function CapturePage() {
  const [transcript, setTranscript] = useState(DEMO_TRANSCRIPT);
  const [result, setResult] = useState<CaptureResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function capture() {
    if (busy || !transcript.trim()) return;
    setBusy(true); setError(""); setResult(null);
    try {
      const res = await fetch("/api/capture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transcript }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
      setResult(data as CaptureResult);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href="/copilot" className="text-neutral-400 hover:text-neutral-100">← Copilot</Link>
        <span className="font-semibold tracking-tight">Expert Knowledge Capture</span>
        <span className="rounded bg-fuchsia-500/15 px-1.5 py-0.5 text-[10px] font-medium text-fuchsia-300 ring-1 ring-fuchsia-500/30">Knowledge Cliff</span>
      </div>
      <p className="mb-4 text-sm text-neutral-400">25% of India&apos;s experienced plant engineers retire within a decade. Capture their tacit knowledge before it walks out the door — and turn it into a graph node and an SOP step.</p>

      <textarea
        value={transcript}
        onChange={(e) => setTranscript(e.target.value)}
        rows={9}
        className="w-full resize-y rounded-xl border border-neutral-800 bg-neutral-900 p-3 text-sm leading-relaxed outline-none focus:border-fuchsia-600"
        placeholder="Paste an interview transcript with a retiring expert…"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button onClick={capture} disabled={busy} className="rounded-lg bg-fuchsia-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-fuchsia-500 disabled:opacity-40">
          {busy ? "Capturing…" : "Capture knowledge"}
        </button>
        <button onClick={() => { setResult(EXAMPLE); setError(""); }} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-sm text-neutral-300 hover:border-fuchsia-600">
          Load example (offline)
        </button>
        {error && <span className="text-xs text-red-300">⚠ {error}{/api|key/i.test(error) ? " — needs an Anthropic key. Use “Load example”." : ""}</span>}
      </div>

      {result && (
        <div className="mt-6 space-y-5">
          <div className="rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/5 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-fuchsia-300/80">Captured from {result.expert}</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-200">{result.summary}</p>
          </div>

          {/* practices */}
          <div>
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Extracted practices</h2>
            <div className="space-y-3">
              {result.practices.map((p, i) => (
                <div key={i} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-neutral-100">{p.title}</span>
                    {p.equipmentTags.map((t) => (
                      <Link key={t} href={`/doc/equipment-register?tag=${encodeURIComponent(t)}`} className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/30">{t}</Link>
                    ))}
                  </div>
                  <p className="mt-2 text-sm text-neutral-300">{p.practice}</p>
                  <dl className="mt-2 grid gap-1 text-xs text-neutral-400 sm:grid-cols-2">
                    <div><dt className="inline font-medium text-neutral-500">Why: </dt><dd className="inline">{p.rationale}</dd></div>
                    <div><dt className="inline font-medium text-neutral-500">Prevents: </dt><dd className="inline">{p.preventsFailure}</dd></div>
                    <div className="sm:col-span-2"><dt className="inline font-medium text-neutral-500">Fills gap: </dt><dd className="inline text-orange-300/90">{p.fillsGap}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          </div>

          {/* proposed SOP addition */}
          <div>
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Proposed procedure update</h2>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
              <p className="text-sm font-medium text-emerald-300">{result.proposedSopAddition.sop} — {result.proposedSopAddition.section}</p>
              <p className="mt-2 whitespace-pre-wrap rounded-lg bg-neutral-950/60 p-3 text-sm leading-relaxed text-neutral-200">{result.proposedSopAddition.text}</p>
            </div>
          </div>

          {/* graph additions */}
          <div>
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Knowledge-graph additions</h2>
            <div className="space-y-1.5">
              {result.graphAdditions.map((g, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm">
                  <span className="font-medium text-sky-300">{g.from}</span>
                  <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-neutral-400">{g.type}</span>
                  <span className="font-medium text-fuchsia-300">{g.to}</span>
                  <span className="ml-auto text-[11px] text-neutral-500">{g.note}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-neutral-600">These triples are written to the knowledge graph so the next technician can ask the Copilot and get this answer — long after the expert has left.</p>
          </div>
        </div>
      )}
    </div>
  );
}
