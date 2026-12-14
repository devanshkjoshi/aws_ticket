import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getOrLoadCache, invalidateCache } from "@/lib/cache/ttl-cache";
import {
  createDefaultCertificateTemplate,
  type CertificateTemplateConfig,
} from "@/lib/pdf/certificate-types";

function getSettingKey(eventId?: string | null): string {
  const clean = eventId && eventId !== "DEFAULT" && eventId !== "ALL" ? eventId : "DEFAULT";
  return `certificate_template:${clean}`;
}

export async function getCertificateTemplate(
  eventId?: string | null
): Promise<CertificateTemplateConfig> {
  const targetEventId = eventId && eventId !== "ALL" ? eventId : "DEFAULT";
  const key = getSettingKey(targetEventId);

  if (!isSupabaseConfigured()) {
    return createDefaultCertificateTemplate(targetEventId);
  }

  return getOrLoadCache(key, 60_000, async () => {
    try {
      const supabase = createAdminClient();
      const { data } = await supabase
        .from("app_settings")
        .select("value_json")
        .eq("key", key)
        .maybeSingle();

      if (data?.value_json) {
        return {
          ...createDefaultCertificateTemplate(targetEventId),
          ...data.value_json,
          eventId: targetEventId,
        };
      }

      // Fallback to shared DEFAULT certificate template if event-specific doesn't exist
      if (targetEventId !== "DEFAULT") {
        const { data: defData } = await supabase
          .from("app_settings")
          .select("value_json")
          .eq("key", "certificate_template:DEFAULT")
          .maybeSingle();
        if (defData?.value_json) {
          return {
            ...createDefaultCertificateTemplate(targetEventId),
            ...defData.value_json,
            eventId: targetEventId,
          };
        }
      }
    } catch {
      // Fallback cleanly
    }
    return createDefaultCertificateTemplate(targetEventId);
  });
}

export async function saveCertificateTemplate(
  config: CertificateTemplateConfig,
  updatedBy: string
): Promise<CertificateTemplateConfig> {
  const targetEventId = config.eventId && config.eventId !== "ALL" ? config.eventId : "DEFAULT";
  const key = getSettingKey(targetEventId);
  const sanitized: CertificateTemplateConfig = {
    ...createDefaultCertificateTemplate(targetEventId),
    ...config,
    eventId: targetEventId,
    canvasWidth: Math.max(400, Number(config.canvasWidth) || 1600),
    canvasHeight: Math.max(300, Number(config.canvasHeight) || 1131),
    elements: Array.isArray(config.elements) ? config.elements : [],
  };

  const supabase = createAdminClient();
  const { error } = await supabase.from("app_settings").upsert(
    {
      key,
      value_json: sanitized,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) {
    throw new Error(error.message || "Failed to save certificate template.");
  }

  invalidateCache(key);
  invalidateCache("certificate_template:DEFAULT");
  return sanitized;
}
