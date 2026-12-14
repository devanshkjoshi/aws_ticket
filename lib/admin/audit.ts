import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";

export interface AuditLogInput {
  adminId?: string | null;
  adminUsername?: string | null;
  adminRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  eventId?: string | null;
  beforeState?: Record<string, any> | null;
  afterState?: Record<string, any> | null;
  details?: Record<string, any> | null;
  ipAddress?: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Records an immutable audit trail entry in `audit_logs`.
 * Falls back cleanly if extended columns from newer migrations are not yet present.
 */
export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const supabase = createAdminClient();
    const safeAdminId = input.adminId && UUID_RE.test(input.adminId) ? input.adminId : null;
    const safeEventId = input.eventId && UUID_RE.test(input.eventId) ? input.eventId : null;

    const fullPayload = {
      admin_id: safeAdminId,
      admin_username: input.adminUsername || "system",
      admin_role: input.adminRole || "system",
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId || null,
      event_id: safeEventId,
      before_state: input.beforeState || null,
      after_state: input.afterState || null,
      details: {
        ...(input.details || {}),
        admin_username: input.adminUsername || "system",
        admin_role: input.adminRole || "system",
        event_id: safeEventId,
      },
      ip_address: input.ipAddress || null,
    };

    const { error } = await supabase.from("audit_logs").insert(fullPayload);
    if (error) {
      // Fallback to base columns from initial migration
      await supabase.from("audit_logs").insert({
        admin_id: safeAdminId,
        action: input.action,
        entity_type: input.entityType,
        entity_id: input.entityId || null,
        details: {
          ...(input.details || {}),
          admin_username: input.adminUsername || "system",
          admin_role: input.adminRole || "system",
          event_id: safeEventId,
          before_state: input.beforeState || null,
          after_state: input.afterState || null,
        },
        ip_address: input.ipAddress || null,
      });
    }
  } catch (err) {
    console.error("Failed to record audit log:", err);
  }
}
