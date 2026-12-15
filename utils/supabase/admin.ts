import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createLocalDbClient } from "@/lib/local-db/client";

let cachedClient: SupabaseClient<any, "public", any> | null = null;
let cachedSignature = "";

function hasRealSupabaseEnv(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return Boolean(url && key && !url.includes("placeholder"));
}

export function isLocalDbEnabled(): boolean {
  if (hasRealSupabaseEnv()) return false;
  return process.env.NODE_ENV !== "production" && process.env.LOCAL_DEMO_DB === "true";
}

export function isSupabaseConfigured(): boolean {
  return hasRealSupabaseEnv() || isLocalDbEnabled();
}

export function createAdminClient(): SupabaseClient<any, "public", any> {
  if (isLocalDbEnabled()) {
    return createLocalDbClient();
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    "placeholder-key";

  const sig = `${supabaseUrl}:${serviceRoleKey}`;
  if (cachedClient && cachedSignature === sig) {
    return cachedClient;
  }

  cachedClient = createClient<any>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: (url, options = {}) =>
        fetch(url, {
          ...options,
          cache: "no-store",
        }),
    },
  });
  cachedSignature = sig;
  return cachedClient;
}
