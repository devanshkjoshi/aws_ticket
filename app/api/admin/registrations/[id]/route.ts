import { NextResponse, after } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import {
  verifyAndSendTicket,
  rejectPayment,
  requestClarification,
  addInternalNote,
  retryEmailForBookingOrJob,
  updateAttendeeName,
  deleteRegistrations,
} from "@/lib/services/registration-workflow";
import { recordAuditLog } from "@/lib/admin/audit";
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

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const supabase = createAdminClient();
    const { data: registration, error } = await supabase
      .from("bookings")
      .select(
        `
        *,
        events(id, title, slug, event_date, event_time, venue_name, venue_location),
        pass_types(id, name, price),
        passes(*),
        payments(*)
        `
      )
      .eq("id", id)
      .single();

    if (error || !registration) {
      return NextResponse.json({ error: "Registration not found." }, { status: 404 });
    }

    const [{ data: responses }, { data: notes }, { data: emailLogs }, { data: emailJobs }, { data: auditHistory }] =
      await Promise.all([
        supabase
          .from("registration_responses")
          .select("*")
          .eq("booking_id", id)
          .order("created_at", { ascending: true }),
        supabase
          .from("registration_notes")
          .select("*")
          .eq("booking_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("email_logs")
          .select("*")
          .eq("booking_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("email_jobs")
          .select("*")
          .eq("booking_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("audit_logs")
          .select("*")
          .eq("entity_id", id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

    return NextResponse.json(
      {
        registration,
        responses: responses || [],
        notes: notes || [],
        emailLogs: emailLogs || [],
        emailJobs: emailJobs || [],
        auditHistory: auditHistory || [],
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const body = await request.json();
    const { action, reason, note, sendNotification, templateId, jobId, backgroundEmail, fullName } = body;
    const baseAppUrl = resolveBaseUrl(request);
    const adminActor = {
      adminId: auth.ctx.adminId,
      username: auth.ctx.username,
      role: auth.ctx.role,
      ipAddress: auth.ctx.ipAddress,
    };

    if (action === "update_name") {
      const result = await updateAttendeeName({
        bookingId: id,
        fullName: String(fullName || ""),
        admin: adminActor,
      });
      return NextResponse.json(
        {
          ...result,
          message: result.success
            ? `Attendee name updated to "${result.fullName}".`
            : result.error || "Failed to update attendee name.",
        },
        { status: result.success ? 200 : 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "verify_and_send") {
      const result = await verifyAndSendTicket({
        bookingId: id,
        admin: adminActor,
        baseAppUrl,
        templateId: templateId || null,
        forceResend: false,
        backgroundEmail: Boolean(backgroundEmail),
        scheduleBackground: (fn) => after(fn),
      });

      return NextResponse.json(
        {
          ...result,
          message: result.emailQueued
            ? `Payment verified & ticket issued (${result.pass?.pass_code})! Sending email in background.`
            : result.emailSent
              ? "Payment verified, ticket generated, and confirmation email sent!"
              : result.verified
                ? `Payment verified & ticket generated (${result.pass?.pass_code}), but email failed: ${result.error}. You can retry from Failed Emails.`
                : result.error || "Verification failed.",
        },
        { status: result.verified ? 200 : 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "resend_email" || action === "retry_email") {
      const result = await retryEmailForBookingOrJob({
        bookingId: id,
        jobId: jobId || null,
        admin: adminActor,
        baseAppUrl,
        ignoreBackoff: true,
      });
      return NextResponse.json(
        {
          ...result,
          message: result.emailSent
            ? "Ticket email delivered successfully without duplicating ticket."
            : `Email retry failed: ${result.error}`,
        },
        { status: result.emailSent ? 200 : 500, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "reject") {
      const result = await rejectPayment({
        bookingId: id,
        admin: adminActor,
        reason,
        sendNotification: Boolean(sendNotification),
        baseAppUrl,
      });
      return NextResponse.json(
        {
          ...result,
          message: result.success ? "Payment marked as rejected." : result.error,
        },
        { status: result.success ? 200 : 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "request_clarification") {
      const result = await requestClarification({
        bookingId: id,
        admin: adminActor,
        note: note || reason || "",
        sendNotification: sendNotification !== false,
        baseAppUrl,
      });
      return NextResponse.json(
        {
          ...result,
          message: result.success ? "Clarification request recorded." : result.error,
        },
        { status: result.success ? 200 : 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "add_note") {
      const result = await addInternalNote({
        bookingId: id,
        admin: adminActor,
        note: note || "",
      });
      return NextResponse.json(
        {
          ...result,
          message: result.success ? "Internal note saved." : result.error,
        },
        { status: result.success ? 200 : 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === "reopen") {
      const supabase = createAdminClient();
      const { error } = await supabase
        .from("bookings")
        .update({
          status: "PENDING",
          payment_status: "PENDING_VERIFICATION",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      await recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: "REGISTRATION_REOPENED",
        entityType: "registration",
        entityId: id,
        ipAddress: auth.ctx.ipAddress,
      });

      return NextResponse.json(
        { success: true, message: "Registration reopened for manual verification." },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 500 });
  }

  try {
    const res = await deleteRegistrations({
      bookingIds: [id],
      admin: {
        adminId: auth.ctx.adminId,
        username: auth.ctx.username,
        role: auth.ctx.role,
        ipAddress: auth.ctx.ipAddress,
      },
    });
    return NextResponse.json(res, {
      status: res.success ? 200 : 404,
      headers: NO_STORE_HEADERS,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to delete attendee." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
