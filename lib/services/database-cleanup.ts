import { createAdminClient } from "@/utils/supabase/admin";
import { invalidateCachePrefix } from "@/lib/cache/ttl-cache";
import { revalidateAllEventRoutes } from "@/lib/cache-revalidate";

export type CleanupScope = "event" | "full";
export type EventCleanupMode = "registrations_only" | "entire_event";
export type FullCleanupMode = "all_activity" | "factory_reset";

export interface CleanupCounts {
  events: number;
  passTypes: number;
  bookings: number;
  passes: number;
  payments: number;
  entryLogs: number;
  emailJobs: number;
  emailLogs: number;
  registrationResponses: number;
  registrationNotes: number;
  registrationForms: number;
  csvImports: number;
  syncLogs: number;
  bulkBatches: number;
  emailTemplates: number;
  discountCoupons: number;
  auditLogs: number;
}

export interface CleanupRequestInput {
  scope: CleanupScope;
  mode: EventCleanupMode | FullCleanupMode;
  eventId?: string | null;
  includeAuditLogs?: boolean;
  confirmText?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateCleanupRequest(
  input: CleanupRequestInput
): { ok: true } | { ok: false; error: string } {
  if (input.scope !== "event" && input.scope !== "full") {
    return { ok: false, error: "Invalid cleanup scope. Must be 'event' or 'full'." };
  }

  const normalizedConfirm = String(input.confirmText || "").trim().toUpperCase();

  if (input.scope === "event") {
    if (!input.eventId || !UUID_RE.test(input.eventId)) {
      return { ok: false, error: "A valid target Event ID is required for event cleanup." };
    }
    if (input.mode !== "registrations_only" && input.mode !== "entire_event") {
      return { ok: false, error: "Invalid event cleanup mode." };
    }
    if (normalizedConfirm !== "DELETE EVENT") {
      return { ok: false, error: 'Please type "DELETE EVENT" exactly to confirm.' };
    }
    return { ok: true };
  }

  if (input.mode !== "all_activity" && input.mode !== "factory_reset") {
    return { ok: false, error: "Invalid full cleanup mode." };
  }
  if (normalizedConfirm !== "DELETE ALL DATA") {
    return { ok: false, error: 'Please type "DELETE ALL DATA" exactly to confirm.' };
  }
  return { ok: true };
}

async function safeCount(queryPromise: PromiseLike<{ count: number | null; error: any }>): Promise<number> {
  try {
    const { count, error } = await queryPromise;
    if (error) return 0;
    return count || 0;
  } catch {
    return 0;
  }
}

function chunkArray<T>(arr: T[], size = 200): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

async function deleteByIdsInChunks(
  supabase: ReturnType<typeof createAdminClient>,
  table: string,
  column: string,
  ids: string[]
): Promise<number> {
  if (ids.length === 0) return 0;
  let totalDeleted = 0;
  for (const chunk of chunkArray(ids, 200)) {
    try {
      const { count } = await supabase
        .from(table)
        .delete({ count: "exact" })
        .in(column, chunk);
      totalDeleted += count || 0;
    } catch {
      // Ignore if table not present in older migration state
    }
  }
  return totalDeleted;
}

async function wipeWholeTable(
  supabase: ReturnType<typeof createAdminClient>,
  table: string
): Promise<number> {
  try {
    const { count, error } = await supabase
      .from(table)
      .delete({ count: "exact" })
      .not("id", "is", null);
    if (error) return 0;
    return count || 0;
  } catch {
    return 0;
  }
}

/**
 * Returns live database record counts globally or scoped to a single event.
 */
export async function getCleanupPreviewCounts(eventId?: string | null): Promise<CleanupCounts> {
  const supabase = createAdminClient();
  const isEventScoped = Boolean(eventId && eventId !== "ALL" && UUID_RE.test(eventId));

  if (!isEventScoped) {
    const [
      events,
      passTypes,
      bookings,
      passes,
      payments,
      entryLogs,
      emailJobs,
      emailLogs,
      registrationResponses,
      registrationNotes,
      registrationForms,
      csvImports,
      syncLogs,
      bulkBatches,
      emailTemplates,
      discountCoupons,
      auditLogs,
    ] = await Promise.all([
      safeCount(supabase.from("events").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("pass_types").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("bookings").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("passes").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("payments").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("entry_logs").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("email_jobs").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("email_logs").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("registration_responses").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("registration_notes").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("registration_forms").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("csv_imports").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("sync_logs").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("bulk_batches").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("email_templates").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("discount_coupons").select("id", { count: "exact", head: true })),
      safeCount(supabase.from("audit_logs").select("id", { count: "exact", head: true })),
    ]);

    return {
      events,
      passTypes,
      bookings,
      passes,
      payments,
      entryLogs,
      emailJobs,
      emailLogs,
      registrationResponses,
      registrationNotes,
      registrationForms,
      csvImports,
      syncLogs,
      bulkBatches,
      emailTemplates,
      discountCoupons,
      auditLogs,
    };
  }

  // Event-scoped counts (fetch booking IDs + pass IDs so child tables without event_id are counted accurately)
  const [{ data: bookingRows }, { data: passRows }, { data: formRows }] = await Promise.all([
    supabase.from("bookings").select("id").eq("event_id", eventId!),
    supabase.from("passes").select("id").eq("event_id", eventId!),
    supabase.from("registration_forms").select("id").eq("event_id", eventId!),
  ]);

  const bookingIds = (bookingRows || []).map((r: any) => r.id);
  const passIds = (passRows || []).map((r: any) => r.id);
  const formIds = (formRows || []).map((r: any) => r.id);

  const [
    passTypes,
    payments,
    entryLogs,
    emailJobs,
    emailLogs,
    registrationResponses,
    registrationNotes,
    csvImports,
    syncLogs,
    bulkBatches,
    emailTemplates,
    discountCoupons,
    auditLogs,
  ] = await Promise.all([
    safeCount(supabase.from("pass_types").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    bookingIds.length > 0
      ? safeCount(supabase.from("payments").select("id", { count: "exact", head: true }).in("booking_id", bookingIds.slice(0, 500)))
      : Promise.resolve(0),
    passIds.length > 0
      ? safeCount(supabase.from("entry_logs").select("id", { count: "exact", head: true }).in("pass_id", passIds.slice(0, 500)))
      : safeCount(supabase.from("entry_logs").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    safeCount(supabase.from("email_jobs").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    safeCount(supabase.from("email_logs").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    bookingIds.length > 0
      ? safeCount(supabase.from("registration_responses").select("id", { count: "exact", head: true }).in("booking_id", bookingIds.slice(0, 500)))
      : Promise.resolve(0),
    bookingIds.length > 0
      ? safeCount(supabase.from("registration_notes").select("id", { count: "exact", head: true }).in("booking_id", bookingIds.slice(0, 500)))
      : Promise.resolve(0),
    safeCount(supabase.from("csv_imports").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    formIds.length > 0
      ? safeCount(supabase.from("sync_logs").select("id", { count: "exact", head: true }).in("form_id", formIds.slice(0, 500)))
      : safeCount(supabase.from("sync_logs").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    safeCount(supabase.from("bulk_batches").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    safeCount(supabase.from("email_templates").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    safeCount(supabase.from("discount_coupons").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
    safeCount(supabase.from("audit_logs").select("id", { count: "exact", head: true }).eq("event_id", eventId!)),
  ]);

  return {
    events: 1,
    passTypes,
    bookings: bookingIds.length,
    passes: passIds.length,
    payments,
    entryLogs,
    emailJobs,
    emailLogs,
    registrationResponses,
    registrationNotes,
    registrationForms: formIds.length,
    csvImports,
    syncLogs,
    bulkBatches,
    emailTemplates,
    discountCoupons,
    auditLogs,
  };
}

/**
 * Executes an event-scoped or full database cleanup in child-before-parent order.
 * Preserves admin_users, email_settings, app_settings, and site config on all modes.
 */
export async function executeDatabaseCleanup(
  input: CleanupRequestInput
): Promise<{
  deleted: Partial<CleanupCounts>;
  eventTitle?: string;
}> {
  const supabase = createAdminClient();
  const deleted: Partial<CleanupCounts> = {};

  if (input.scope === "event") {
    const eventId = input.eventId!;
    const { data: evRow } = await supabase
      .from("events")
      .select("id, title")
      .eq("id", eventId)
      .maybeSingle();

    if (!evRow) {
      throw new Error("Target event not found.");
    }

    const [{ data: bookingRows }, { data: passRowsByEvent }, { data: formRows }] = await Promise.all([
      supabase.from("bookings").select("id").eq("event_id", eventId),
      supabase.from("passes").select("id").eq("event_id", eventId),
      supabase.from("registration_forms").select("id").eq("event_id", eventId),
    ]);

    const bookingIds = (bookingRows || []).map((r: any) => r.id);
    const { data: passRowsByBooking } =
      bookingIds.length > 0
        ? await supabase.from("passes").select("id").in("booking_id", bookingIds.slice(0, 1000))
        : { data: [] as any[] };

    const passIds = Array.from(
      new Set([
        ...(passRowsByEvent || []).map((r: any) => r.id),
        ...(passRowsByBooking || []).map((r: any) => r.id),
      ])
    );
    const formIds = (formRows || []).map((r: any) => r.id);

    // 1. Leaf telemetry & logs
    deleted.entryLogs =
      (await deleteByIdsInChunks(supabase, "entry_logs", "pass_id", passIds)) +
      ((await supabase.from("entry_logs").delete({ count: "exact" }).eq("event_id", eventId)).count || 0);
    deleted.emailLogs =
      (await deleteByIdsInChunks(supabase, "email_logs", "booking_id", bookingIds)) +
      ((await supabase.from("email_logs").delete({ count: "exact" }).eq("event_id", eventId)).count || 0);
    deleted.emailJobs =
      (await deleteByIdsInChunks(supabase, "email_jobs", "booking_id", bookingIds)) +
      ((await supabase.from("email_jobs").delete({ count: "exact" }).eq("event_id", eventId)).count || 0);

    // 2. Child booking entities
    deleted.registrationResponses = await deleteByIdsInChunks(supabase, "registration_responses", "booking_id", bookingIds);
    deleted.registrationNotes = await deleteByIdsInChunks(supabase, "registration_notes", "booking_id", bookingIds);
    deleted.payments = await deleteByIdsInChunks(supabase, "payments", "booking_id", bookingIds);
    deleted.passes =
      (await deleteByIdsInChunks(supabase, "passes", "id", passIds)) +
      ((await supabase.from("passes").delete({ count: "exact" }).eq("event_id", eventId)).count || 0);

    // 3. Bookings & operational batch/import logs
    const { count: bookingsDel } = await supabase
      .from("bookings")
      .delete({ count: "exact" })
      .eq("event_id", eventId);
    deleted.bookings = bookingsDel || 0;

    deleted.bulkBatches =
      (await supabase.from("bulk_batches").delete({ count: "exact" }).eq("event_id", eventId)).count || 0;
    deleted.syncLogs =
      (await deleteByIdsInChunks(supabase, "sync_logs", "form_id", formIds)) +
      ((await supabase.from("sync_logs").delete({ count: "exact" }).eq("event_id", eventId)).count || 0);
    deleted.csvImports =
      (await supabase.from("csv_imports").delete({ count: "exact" }).eq("event_id", eventId)).count || 0;

    if (input.includeAuditLogs) {
      deleted.auditLogs =
        (await supabase.from("audit_logs").delete({ count: "exact" }).eq("event_id", eventId)).count || 0;
    }

    // 4. Optional full event teardown
    if (input.mode === "entire_event") {
      deleted.registrationForms =
        (await supabase.from("registration_forms").delete({ count: "exact" }).eq("event_id", eventId)).count || 0;
      deleted.discountCoupons =
        (await supabase.from("discount_coupons").delete({ count: "exact" }).eq("event_id", eventId)).count || 0;
      deleted.emailTemplates =
        (await supabase.from("email_templates").delete({ count: "exact" }).eq("event_id", eventId)).count || 0;
      deleted.passTypes =
        (await supabase.from("pass_types").delete({ count: "exact" }).eq("event_id", eventId)).count || 0;
      const { count: eventsDelCount, error: eventDelErr } = await supabase
        .from("events")
        .delete({ count: "exact" })
        .eq("id", eventId);
      if (eventDelErr) {
        throw new Error(`Failed to delete event row: ${eventDelErr.message}`);
      }
      deleted.events = eventsDelCount || 0;
    } else {
      // Clear default stats/sync timestamps on kept forms
      await supabase
        .from("registration_forms")
        .update({ last_synced_at: null, last_sync_status: null, total_submissions: 0 })
        .eq("event_id", eventId);
    }

    invalidateCachePrefix("email-template:");
    await revalidateAllEventRoutes();
    return { deleted, eventTitle: evRow.title };
  }

  // FULL DATABASE CLEANUP
  deleted.entryLogs = await wipeWholeTable(supabase, "entry_logs");
  deleted.emailLogs = await wipeWholeTable(supabase, "email_logs");
  deleted.emailJobs = await wipeWholeTable(supabase, "email_jobs");
  deleted.registrationResponses = await wipeWholeTable(supabase, "registration_responses");
  deleted.registrationNotes = await wipeWholeTable(supabase, "registration_notes");
  deleted.payments = await wipeWholeTable(supabase, "payments");
  deleted.passes = await wipeWholeTable(supabase, "passes");
  deleted.bookings = await wipeWholeTable(supabase, "bookings");
  deleted.bulkBatches = await wipeWholeTable(supabase, "bulk_batches");
  deleted.syncLogs = await wipeWholeTable(supabase, "sync_logs");
  deleted.csvImports = await wipeWholeTable(supabase, "csv_imports");

  if (input.includeAuditLogs) {
    deleted.auditLogs = await wipeWholeTable(supabase, "audit_logs");
  }

  if (input.mode === "factory_reset") {
    deleted.registrationForms = await wipeWholeTable(supabase, "registration_forms");
    deleted.discountCoupons = await wipeWholeTable(supabase, "discount_coupons");
    deleted.emailTemplates = await wipeWholeTable(supabase, "email_templates");
    deleted.passTypes = await wipeWholeTable(supabase, "pass_types");
    deleted.events = await wipeWholeTable(supabase, "events");
  } else {
    await supabase
      .from("registration_forms")
      .update({ last_synced_at: null, last_sync_status: null, total_submissions: 0 })
      .not("id", "is", null);
  }

  // Reset sent counter cleanly in email_settings without deleting SMTP config
  try {
    await supabase.from("email_settings").update({ total_sent: 0 }).not("id", "is", null);
  } catch {}

  invalidateCachePrefix("email-template:");
  await revalidateAllEventRoutes();
  return { deleted };
}
