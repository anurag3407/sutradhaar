/**
 * POST /api/capture — structure a retiring expert's interview transcript into
 * durable plant knowledge (practices + SOP addition + graph additions).
 * Body: { transcript: string }.
 */
import { runCapture } from "@/lib/agent/capture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let transcript = "";
  try {
    const body = (await request.json()) as { transcript?: string };
    transcript = body.transcript ?? "";
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!transcript.trim()) return Response.json({ error: "Empty transcript" }, { status: 400 });

  try {
    const result = await runCapture(transcript);
    return Response.json(result);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
