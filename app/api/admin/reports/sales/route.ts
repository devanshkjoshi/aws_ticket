import { NextResponse } from "next/server";
import {
  fetchSalesReportData,
  generateSalesExcelWorkbook,
} from "@/lib/reports/generate-sales-workbook";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { requireAdminContext } from "@/lib/admin/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database not configured." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format");
    const eventId = searchParams.get("eventId") || undefined;
    const isExport = searchParams.get("export") === "true" || format === "excel" || format === "xlsx";

    if (isExport) {
      const workbook = await generateSalesExcelWorkbook(eventId);
      const buffer = await workbook.xlsx.writeBuffer();

      const timestamp = new Date().toISOString().split("T")[0];
      const suffix = eventId && eventId !== "ALL" ? `_${eventId.slice(0, 8)}` : "";
      const filename = `AWS_SBG_Sales_Report${suffix}_${timestamp}.xlsx`;

      return new Response(buffer, {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }

    const data = await fetchSalesReportData(eventId);
    return NextResponse.json({
      success: true,
      eventTitle: data.eventTitle,
      summary: data.summary,
      passes: data.passes,
    }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    console.error("Sales report API error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to fetch sales data." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database not configured." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const { bookingId, paymentMode, amount, paymentReference, entryStatus } = body;

    if (!bookingId) {
      return NextResponse.json(
        { error: "Missing bookingId." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // 1. Update Booking amount if provided
    if (typeof amount === "number") {
      await supabase
        .from("bookings")
        .update({
          amount: Math.max(0, amount),
          updated_at: new Date().toISOString(),
        })
        .eq("id", bookingId);
    }

    // 2. Update Payment record (handle bookings with 1 or multiple payment rows cleanly)
    if (paymentMode || paymentReference) {
      const { data: existingPayments } = await supabase
        .from("payments")
        .select("*")
        .eq("booking_id", bookingId)
        .order("created_at", { ascending: false });

      const existingPayment = (existingPayments || [])[0] || null;
      const targetMethod = (paymentMode || "Cash").trim();
      const targetRef =
        paymentReference?.trim() ||
        existingPayment?.provider_payment_id ||
        `ADMIN_${targetMethod.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_${Date.now()}`;

      const resolvedProvider =
        targetMethod.toLowerCase() === "razorpay" ? "razorpay" : "manual_admin";

      if (existingPayment) {
        await supabase
          .from("payments")
          .update({
            provider: resolvedProvider,
            status: "SUCCESS",
            provider_payment_id: targetRef,
            amount: typeof amount === "number" ? amount : existingPayment.amount,
            raw_payload: {
              ...(existingPayment.raw_payload || {}),
              payment_method: targetMethod,
              reference: targetRef,
              updated_at: new Date().toISOString(),
            },
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingPayment.id);
      } else {
        await supabase.from("payments").insert({
          booking_id: bookingId,
          provider: resolvedProvider,
          provider_order_id: `MANUAL_${Date.now()}`,
          provider_payment_id: targetRef,
          amount: typeof amount === "number" ? amount : 0,
          currency: "INR",
          status: "SUCCESS",
          raw_payload: {
            payment_method: targetMethod,
            reference: targetRef,
            created_by: "admin",
            timestamp: new Date().toISOString(),
          },
        });
      }
    }

    // 3. Update Pass Entry Status if provided
    if (entryStatus) {
      const { data: pass } = await supabase
        .from("passes")
        .select("id, entry_status")
        .eq("booking_id", bookingId)
        .maybeSingle();

      if (pass) {
        await supabase
          .from("passes")
          .update({
            entry_status: entryStatus,
            entered_at: entryStatus === "ENTERED" ? new Date().toISOString() : null,
            status: entryStatus === "ENTERED" ? "USED" : "ACTIVE",
            updated_at: new Date().toISOString(),
          })
          .eq("id", pass.id);
      }
    }

    return NextResponse.json({
      success: true,
      message: "Pass details updated successfully.",
    });
  } catch (err: any) {
    console.error("Sales report PATCH error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to update pass details." },
      { status: 500 }
    );
  }
}
