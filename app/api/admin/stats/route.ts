import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get("eventId");

    if (!isSupabaseConfigured()) {
      return NextResponse.json({
        stats: {
          totalRegistrations: 0,
          pendingPayments: 0,
          verifiedPayments: 0,
          rejectedPayments: 0,
          ticketsGenerated: 0,
          emailsSent: 0,
          emailsPending: 0,
          failedEmails: 0,
          paid: 0,
          pending: 0,
          failed: 0,
          totalRevenue: 0,
        },
        eventBreakdown: [],
        dailySeries: [],
        sourceBreakdown: { GOOGLE_FORM: 0, CSV_IMPORT: 0, DIRECT: 0, ADMIN_MANUAL: 0 },
        todayRegistrations: [],
      });
    }

    const supabase = createAdminClient();

    let bookingsQuery = supabase
      .from("bookings")
      .select(
        "id, event_id, full_name, enrollment_id, registration_code, registration_source, amount, status, payment_status, ticket_status, email_status, created_at"
      )
      .order("created_at", { ascending: false });

    let passesCountQuery = supabase
      .from("passes")
      .select("id, entry_status, swag_claimed, lunch_claimed, event_id, status")
      .in("status", ["ACTIVE", "USED"]);

    if (eventId && eventId !== "ALL") {
      bookingsQuery = bookingsQuery.eq("event_id", eventId);
      passesCountQuery = passesCountQuery.eq("event_id", eventId);
    }

    const [{ data: bookings }, { data: events }, { data: passStatuses }] = await Promise.all([
      bookingsQuery,
      supabase.from("events").select("id, title, event_date, total_capacity").order("event_date", { ascending: true }),
      passesCountQuery,
    ]);

    const rows = bookings || [];

    let totalRegistrations = 0;
    let pendingPayments = 0;
    let verifiedPayments = 0;
    let rejectedPayments = 0;
    let ticketsGenerated = 0;
    let emailsSent = 0;
    let emailsPending = 0;
    let failedEmails = 0;
    let totalRevenue = 0;

    const sourceBreakdown: Record<string, number> = {
      GOOGLE_FORM: 0,
      CSV_IMPORT: 0,
      DIRECT: 0,
      ADMIN_MANUAL: 0,
    };

    const eventMap = new Map<
      string,
      {
        eventId: string;
        eventTitle: string;
        eventDate: string;
        total: number;
        pending: number;
        verified: number;
        rejected: number;
        ticketsGenerated: number;
        emailsSent: number;
        failedEmails: number;
        revenue: number;
      }
    >();

    for (const ev of events || []) {
      eventMap.set(ev.id, {
        eventId: ev.id,
        eventTitle: ev.title,
        eventDate: ev.event_date,
        total: 0,
        pending: 0,
        verified: 0,
        rejected: 0,
        ticketsGenerated: 0,
        emailsSent: 0,
        failedEmails: 0,
        revenue: 0,
      });
    }

    const dailyMap = new Map<string, { date: string; total: number; verified: number }>();

    for (const r of rows) {
      totalRegistrations++;
      const pStatus = r.payment_status || (r.status === "CONFIRMED" ? "VERIFIED" : r.status === "CANCELLED" || r.status === "FAILED" ? "REJECTED" : "PENDING_VERIFICATION");
      const tStatus = r.ticket_status || "NOT_GENERATED";
      const eStatus = r.email_status || "NOT_SENT";
      const src = r.registration_source || "DIRECT";

      sourceBreakdown[src] = (sourceBreakdown[src] || 0) + 1;

      if (pStatus === "VERIFIED") {
        verifiedPayments++;
        totalRevenue += Number(r.amount || 0);
      } else if (pStatus === "REJECTED") {
        rejectedPayments++;
      } else {
        pendingPayments++;
      }

      if (tStatus === "GENERATED") ticketsGenerated++;
      if (eStatus === "SENT" || eStatus === "DELIVERED") emailsSent++;
      else if (eStatus === "FAILED") failedEmails++;
      else if (pStatus === "VERIFIED") emailsPending++;

      const evKey = r.event_id || "unassigned";
      if (!eventMap.has(evKey)) {
        eventMap.set(evKey, {
          eventId: evKey,
          eventTitle: (r as any).events?.title || "General Event",
          eventDate: (r as any).events?.event_date || "",
          total: 0,
          pending: 0,
          verified: 0,
          rejected: 0,
          ticketsGenerated: 0,
          emailsSent: 0,
          failedEmails: 0,
          revenue: 0,
        });
      }
      const evStat = eventMap.get(evKey)!;
      evStat.total++;
      if (pStatus === "VERIFIED") {
        evStat.verified++;
        evStat.revenue += Number(r.amount || 0);
      } else if (pStatus === "REJECTED") {
        evStat.rejected++;
      } else {
        evStat.pending++;
      }
      if (tStatus === "GENERATED") evStat.ticketsGenerated++;
      if (eStatus === "SENT" || eStatus === "DELIVERED") evStat.emailsSent++;
      if (eStatus === "FAILED") evStat.failedEmails++;

      const dayKey = new Date(r.created_at).toISOString().slice(0, 10);
      const dayEntry = dailyMap.get(dayKey) || { date: dayKey, total: 0, verified: 0 };
      dayEntry.total++;
      if (pStatus === "VERIFIED") dayEntry.verified++;
      dailyMap.set(dayKey, dayEntry);
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayRegistrations = rows
      .filter((r) => new Date(r.created_at) >= startOfToday)
      .slice(0, 10)
      .map((r) => {
        const evStat = eventMap.get(r.event_id || "unassigned");
        return {
          ...r,
          events: evStat ? { id: evStat.eventId, title: evStat.eventTitle, event_date: evStat.eventDate } : null,
        };
      });

    const dailySeries = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);

    const issuedPasses = passStatuses || [];
    const scannedPasses = issuedPasses.filter((p: any) => p.entry_status === "ENTERED").length;
    const notScannedPasses = Math.max(0, issuedPasses.length - scannedPasses);
    const swagClaimed = issuedPasses.filter((p: any) => Boolean(p.swag_claimed)).length;
    const lunchClaimed = issuedPasses.filter((p: any) => Boolean(p.lunch_claimed)).length;

    return NextResponse.json(
      {
        stats: {
          totalRegistrations,
          pendingPayments,
          verifiedPayments,
          rejectedPayments,
          ticketsGenerated,
          emailsSent,
          emailsPending,
          failedEmails,
          paid: verifiedPayments,
          pending: pendingPayments,
          failed: rejectedPayments,
          totalRevenue,
          totalPassesIssued: issuedPasses.length,
          scannedPasses,
          notScannedPasses,
          swagClaimed,
          lunchClaimed,
        },
        eventBreakdown: Array.from(eventMap.values()).filter((e) => !eventId || eventId === "ALL" || e.eventId === eventId),
        dailySeries,
        sourceBreakdown,
        todayRegistrations,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        error: err.message,
        stats: {
          totalRegistrations: 0,
          pendingPayments: 0,
          verifiedPayments: 0,
          rejectedPayments: 0,
          ticketsGenerated: 0,
          emailsSent: 0,
          emailsPending: 0,
          failedEmails: 0,
          paid: 0,
          pending: 0,
          failed: 0,
          totalRevenue: 0,
        },
        eventBreakdown: [],
        dailySeries: [],
        todayRegistrations: [],
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
