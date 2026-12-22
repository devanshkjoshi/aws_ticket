import { createAdminClient } from "@/utils/supabase/admin";
import {
  verifyAndSendTicket,
  rejectPayment,
  retryEmailForBookingOrJob,
  type AdminActor,
} from "./registration-workflow";

export type BulkBatchType =
  | "BULK_VERIFY_SEND"
  | "BULK_REJECT"
  | "BULK_SEND_TICKETS"
  | "BULK_RETRY_FAILED";

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = items[idx++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

export async function createBulkBatch(params: {
  batchType: BulkBatchType;
  eventId?: string | null;
  adminUsername: string;
  totalSelected: number;
}): Promise<string | null> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("bulk_batches")
      .insert({
        batch_type: params.batchType,
        event_id: params.eventId && params.eventId !== "ALL" ? params.eventId : null,
        admin_username: params.adminUsername,
        total_selected: params.totalSelected,
        status: "PROCESSING",
      })
      .select("id")
      .single();

    if (error || !data) return null;
    return data.id;
  } catch {
    return null;
  }
}

export async function executeBulkBatch(params: {
  batchId: string | null;
  batchType: BulkBatchType;
  bookingIds: string[];
  admin: AdminActor;
  baseAppUrl: string;
  rejectionReason?: string;
  templateId?: string | null;
  concurrency?: number;
  paceDelayMs?: number;
}): Promise<{
  totalSelected: number;
  verifiedCount: number;
  rejectedCount: number;
  ticketsGeneratedCount: number;
  emailsSentCount: number;
  emailsFailedCount: number;
  errors: Array<{ bookingId: string; error: string }>;
}> {
  const {
    batchId,
    batchType,
    bookingIds,
    admin,
    baseAppUrl,
    rejectionReason,
    templateId,
    concurrency = 5,
    paceDelayMs = 0,
  } = params;

  const supabase = createAdminClient();
  let verifiedCount = 0;
  let rejectedCount = 0;
  let ticketsGeneratedCount = 0;
  let emailsSentCount = 0;
  let emailsFailedCount = 0;
  const errors: Array<{ bookingId: string; error: string }> = [];

  const syncBatchProgress = async (finalStatus?: "COMPLETED" | "PARTIAL" | "FAILED") => {
    if (!batchId) return;
    try {
      await supabase
        .from("bulk_batches")
        .update({
          verified_count: verifiedCount,
          rejected_count: rejectedCount,
          tickets_generated_count: ticketsGeneratedCount,
          emails_sent_count: emailsSentCount,
          emails_failed_count: emailsFailedCount,
          status: finalStatus || "PROCESSING",
          summary_json: { errors: errors.slice(0, 50) },
          updated_at: new Date().toISOString(),
        })
        .eq("id", batchId);
    } catch {
      // ignore if table not migrated
    }
  };

  let processedSoFar = 0;

  await runWithConcurrency(bookingIds, concurrency, async (bookingId) => {
    try {
      if (batchType === "BULK_REJECT") {
        const res = await rejectPayment({
          bookingId,
          admin,
          reason: rejectionReason,
          sendNotification: false,
          baseAppUrl,
        });
        if (res.success) rejectedCount++;
        else errors.push({ bookingId, error: res.error || "Rejection failed" });
      } else if (batchType === "BULK_RETRY_FAILED") {
        const res = await retryEmailForBookingOrJob({
          bookingId,
          admin,
          baseAppUrl,
          ignoreBackoff: true,
        });
        if (res.verified) verifiedCount++;
        if (res.ticketGenerated) ticketsGeneratedCount++;
        if (res.emailSent) emailsSentCount++;
        else {
          emailsFailedCount++;
          errors.push({ bookingId, error: res.error || "Retry failed" });
        }
      } else {
        // BULK_VERIFY_SEND or BULK_SEND_TICKETS
        const res = await verifyAndSendTicket({
          bookingId,
          admin,
          baseAppUrl,
          templateId,
          forceResend: batchType === "BULK_SEND_TICKETS",
          batchId,
        });
        if (res.verified) verifiedCount++;
        if (res.ticketGenerated) ticketsGeneratedCount++;
        if (res.emailSent) emailsSentCount++;
        else {
          emailsFailedCount++;
          errors.push({ bookingId, error: res.error || "Send failed" });
        }
      }
    } catch (err: any) {
      emailsFailedCount++;
      errors.push({ bookingId, error: err?.message || "Unexpected error" });
    }
    processedSoFar++;
    if (processedSoFar % 2 === 0 || processedSoFar === bookingIds.length) {
      await syncBatchProgress();
    }
    if (paceDelayMs > 0 && batchType !== "BULK_REJECT" && processedSoFar < bookingIds.length) {
      const jitter = Math.floor(Math.random() * 250);
      await new Promise((resolve) => setTimeout(resolve, paceDelayMs + jitter));
    }
  });

  const finalStatus =
    emailsFailedCount > 0 && emailsSentCount === 0 && rejectedCount === 0
      ? "FAILED"
      : errors.length > 0
        ? "PARTIAL"
        : "COMPLETED";

  await syncBatchProgress(finalStatus);

  return {
    totalSelected: bookingIds.length,
    verifiedCount,
    rejectedCount,
    ticketsGeneratedCount,
    emailsSentCount,
    emailsFailedCount,
    errors,
  };
}
