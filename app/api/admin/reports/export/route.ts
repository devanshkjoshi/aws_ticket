import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { buildSafeCsv } from "@/lib/security/csv-sanitize";
import { generateSalesExcelWorkbook } from "@/lib/reports/generate-sales-workbook";
import { recordAuditLog } from "@/lib/admin/audit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get("eventId") || "ALL";
    const dataset = searchParams.get("dataset") || "registrations"; // registrations | verified | pending | rejected | email_logs
    const format = searchParams.get("format") || "csv"; // csv | xlsx

    if (format === "xlsx") {
      const workbook = await generateSalesExcelWorkbook(eventId === "ALL" ? undefined : eventId);
      const buffer = await workbook.xlsx.writeBuffer();
      const dateStr = new Date().toISOString().split("T")[0];
      return new Response(buffer, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="AWS_SBG_Report_${dateStr}.xlsx"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const supabase = createAdminClient();
    const dateStr = new Date().toISOString().split("T")[0];

    if (dataset === "email_logs") {
      let q = supabase
        .from("email_logs")
        .select("*, events(title)")
        .order("created_at", { ascending: false })
        .limit(5000);
      if (eventId !== "ALL") q = q.eq("event_id", eventId);
      const { data } = await q;

      const csv = buildSafeCsv(
        ["Log ID", "Event", "Recipient Email", "Subject", "Status", "Delivery Status", "Message ID", "Error", "Timestamp"],
        (data || []).map((row: any) => [
          row.id,
          row.events?.title || "-",
          row.recipient_email,
          row.subject,
          row.status,
          row.delivery_status || "-",
          row.provider_message_id || "-",
          row.error_message || "",
          row.created_at,
        ])
      );

      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="aws_sbg_email_logs_${dateStr}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    let q = supabase
      .from("bookings")
      .select("*, events(title), passes(pass_code, entry_status, status)")
      .order("created_at", { ascending: false })
      .limit(5000);

    if (eventId !== "ALL") q = q.eq("event_id", eventId);
    if (dataset === "verified") q = q.eq("payment_status", "VERIFIED");
    else if (dataset === "pending") q = q.in("payment_status", ["PENDING_VERIFICATION", "CLARIFICATION_REQUESTED"]);
    else if (dataset === "rejected") q = q.eq("payment_status", "REJECTED");

    const { data: rows } = await q;

    const csv = buildSafeCsv(
      [
        "Registration ID",
        "Source",
        "Event",
        "Attendee Name",
        "Email",
        "Mobile",
        "College",
        "Department",
        "Semester / Year",
        "Pass Category",
        "Passes",
        "Amount (INR)",
        "UPI Transaction ID",
        "Payment Status",
        "Verified By",
        "Verified At",
        "Ticket ID",
        "Ticket Status",
        "Email Status",
        "Registered At",
      ],
      (rows || []).map((r: any) => {
        const p = Array.isArray(r.passes) ? r.passes[0] : r.passes;
        return [
          r.registration_code || r.enrollment_id || r.id,
          r.registration_source || "DIRECT",
          r.events?.title || "-",
          r.full_name,
          r.email,
          r.mobile_number,
          r.college_institution || "LJIET",
          r.department,
          r.year_semester,
          r.pass_category || "Builder Pass",
          r.num_passes || 1,
          r.amount,
          r.upi_transaction_id || "-",
          r.payment_status || r.status,
          r.verified_by_name || "-",
          r.verified_at || "-",
          p?.pass_code || "-",
          r.ticket_status || (p ? "GENERATED" : "NOT_GENERATED"),
          r.email_status || "NOT_SENT",
          r.submitted_at || r.created_at,
        ];
      })
    );

    await recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "REPORT_EXPORTED",
      entityType: "report",
      eventId: eventId !== "ALL" ? eventId : null,
      details: { dataset, format, rowCount: (rows || []).length },
      ipAddress: auth.ctx.ipAddress,
    });

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="aws_sbg_${dataset}_${dateStr}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
