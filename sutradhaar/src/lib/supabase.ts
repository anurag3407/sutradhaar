/**
 * Supabase admin client (service-role) — used for file storage of raw documents
 * and any auth/admin operations. Vector reads/writes go through db.ts (pgvector).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let _admin: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (!_admin) {
    const { url, serviceRoleKey } = env.supabase();
    _admin = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return _admin;
}
