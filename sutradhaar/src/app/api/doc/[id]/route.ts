/**
 * GET /api/doc/[id] — one source document (live Supabase, demo fallback).
 */
import { getDocView } from "@/lib/retrieve/doc-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDocView(id);
  if (!doc) return Response.json({ error: "Document not found" }, { status: 404 });
  return Response.json(doc);
}
