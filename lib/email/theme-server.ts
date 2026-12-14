import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getOrLoadCache, invalidateCachePrefix } from "@/lib/cache/ttl-cache";
import { DEFAULT_EMAIL_THEME, mergeEmailTheme, type EmailThemeConfig } from "./theme";

const EMAIL_THEME_KEY = "default_email_theme";
const CACHE_KEY = "email-theme:active";

export async function getActiveEmailTheme(): Promise<EmailThemeConfig> {
  if (!isSupabaseConfigured()) {
    return { ...DEFAULT_EMAIL_THEME };
  }

  return getOrLoadCache(CACHE_KEY, 60_000, async () => {
    try {
      const supabase = createAdminClient();
      const { data } = await supabase
        .from("app_settings")
        .select("value_json")
        .eq("key", EMAIL_THEME_KEY)
        .maybeSingle();

      if (data?.value_json) {
        return mergeEmailTheme(data.value_json);
      }
    } catch {
      // Fallback cleanly to AWS Navy & Gold default theme
    }
    return { ...DEFAULT_EMAIL_THEME };
  });
}

export async function saveActiveEmailTheme(
  theme: Partial<EmailThemeConfig>,
  updatedBy: string
): Promise<EmailThemeConfig> {
  const merged = mergeEmailTheme(theme);
  const supabase = createAdminClient();

  const { error } = await supabase.from("app_settings").upsert(
    {
      key: EMAIL_THEME_KEY,
      value_json: merged,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) {
    throw new Error(error.message || "Failed to save email theme.");
  }

  invalidateCachePrefix("email-theme:");
  invalidateCachePrefix("email-template:");
  return merged;
}
