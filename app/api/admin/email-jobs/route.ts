import { NextResponse, after } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { retryEmailForBookingOrJob } from "@/lib/services/registration-workflow";
import { createBulkBatch, executeBulkBatch } from "@/lib/services/bulk-processor";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";

function resolveBaseUrl(request: Request): string {
  const origin = request.headers.get("origin");
  if (origin && !origin.includes("undefined")) return origin.replace(/\/+$/, "");
  const host = request.headers.get("host");
  if (host) {
    const proto = request.headers.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return (process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app").replace(/\/+$/, "");
}

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ jobs: [], logs: [], total: 0 }, { headers: NO_STORE_HEADERS });
  }

  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const bucket = searchParams.get("bucket") || "sent"; // sent | failed | all
    const eventId = searchParams.get("eventId") || "ALL";
    const search = (searchParams.get("search") || "").trim();
    const bookingId = searchParams.get("bookingId");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(5, parseInt(searchParams.get("pageSize") || "25", 10) || 25));

    if (bookingId) {
      const [{ data: logs }, { data: jobs }] = await Promise.all([
        supabase
          .from("email_logs")
          .select("*")
          .eq("booking_id", bookingId)
          .order("created_at", { ascending: false }),
        supabase
          .from("email_jobs")
          .select("*")
          .eq("booking_id", bookingId)
          .order("created_at", { ascending: false }),
      ]);
      return NextResponse.json({ logs: logs || [], jobs: jobs || [] }, { headers: NO_STORE_HEADERS });
    }

    let query = supabase
      .from("email_jobs")
      .select(
        `
        *,
        bookings(id, registration_code, full_name, email, enrollment_id, pass_category, amount, payment_status, email_status),
        passes(id, pass_code, status),
        events(id, title, slug)
        `,
        { count: "exact" }
      )
      .order("updated_at", { ascending: false });

    if (bucket === "sent") {
      query = query.in("status", ["SENT", "DELIVERED"]);
    } else if (bucket === "failed") {
      query = query.eq("status", "FAILED");
    }

    if (eventId && eventId !== "ALL") {
      query = query.eq("event_id", eventId);
    }

    if (search) {
      const safe = search.replace(/[%_]/g, "");
      query = query.or(`recipient_email.ilike.%${safe}%,last_error.ilike.%${safe}%`);
    }

    const from = (page - 1) * pageSize;
    const { data: jobs, count, error } = await query.range(from, from + pageSize - 1);

    if (error) {
      // Fallback to bookings table if email_jobs not yet migrated
      let bQuery = supabase
        .from("bookings")
        .select(
          "id, event_id, registration_code, full_name, email, email_status, payment_status, updated_at, events(id, title), passes(id, pass_code)",
          { count: "exact" }
        )
        .order("updated_at", { ascending: false });

      if (bucket === "sent") bQuery = bQuery.in("email_status", ["SENT", "DELIVERED"]);
      else if (bucket === "failed") bQuery = bQuery.eq("email_status", "FAILED");
      if (eventId && eventId !== "ALL") bQuery = bQuery.eq("event_id", eventId);

      const { data: bRows, count: bCount } = await bQuery.range(from, from + pageSize - 1);
      const mapped = (bRows || []).map((b: any) => {
        const p = Array.isArray(b.passes) ? b.passes[0] : b.passes;
        return {
          id: b.id,
          booking_id: b.id,
          pass_id: p?.id || null,
          event_id: b.event_id,
          recipient_email: b.email,
          status: b.email_status === "FAILED" ? "FAILED" : "SENT",
          attempt_count: 1,
          sent_at: b.updated_at,
          last_attempt_at: b.updated_at,
          bookings: b,
          passes: p,
          events: b.events,
        };
      });
      return NextResponse.json(
        {
          jobs: mapped,
          total: bCount || 0,
          page,
          pageSize,
          totalPages: Math.max(1, Math.ceil((bCount || 0) / pageSize)),
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        jobs: jobs || [],
        total: count || 0,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil((count || 0) / pageSize)),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const body = await request.json();
    const { action, jobId, bookingId, bookingIds, eventId, ignoreBackoff = true } = body;
    const baseAppUrl = resolveBaseUrl(request);
    const adminActor = {
      adminId: auth.ctx.adminId,
      username: auth.ctx.username,
      role: auth.ctx.role,
      ipAddress: auth.ctx.ipAddress,
    };

    if (action === "retry_single" || action === "resend") {
      const res = await retryEmailForBookingOrJob({
        jobId: jobId || null,
        bookingId: bookingId || null,
        admin: adminActor,
        baseAppUrl,
        ignoreBackoff: Boolean(ignoreBackoff),
      });
      return NextResponse.json(
        {
          ...res,
          message: res.emailSent
            ? "Email delivered successfully."
            : `Email delivery failed: ${res.error}`,
        },
        { status: res.emailSent ? 200 : 500, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "retry_selected" || action === "retry_all_eligible") {
      const supabase = createAdminClient();
      let targetBookingIds: string[] = Array.isArray(bookingIds) ? bookingIds : [];

      if (action === "retry_all_eligible") {
        let q = supabase
          .from("bookings")
          .select("id")
          .eq("payment_status", "VERIFIED")
          .eq("email_status", "FAILED");
        if (eventId && eventId !== "ALL") q = q.eq("event_id", eventId);
        const { data: failedRows } = await q.limit(500);
        targetBookingIds = (failedRows || []).map((r) => r.id);
      }

      if (targetBookingIds.length === 0) {
        return NextResponse.json({
          success: true,
          batchId: null,
          totalSelected: 0,
          message: "No eligible failed emails found to retry.",
        });
      }

      const batchId = await createBulkBatch({
        batchType: "BULK_RETRY_FAILED",
        eventId: eventId || null,
        adminUsername: auth.ctx.username,
        totalSelected: targetBookingIds.length,
      });

      after(async () => {
        await executeBulkBatch({
          batchId,
          batchType: "BULK_RETRY_FAILED",
          bookingIds: targetBookingIds,
          admin: adminActor,
          baseAppUrl,
          concurrency: 3,
        });
      });

      return NextResponse.json({
        success: true,
        batchId,
        totalSelected: targetBookingIds.length,
        message: `Queued background retry for ${targetBookingIds.length} failed email(s).`,
      });
    }

    return NextResponse.json({ error: "Invalid email action." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
