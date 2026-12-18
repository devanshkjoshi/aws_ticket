import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import {
  DEFAULT_TICKET_CONFIRMATION_TEMPLATE,
  DEFAULT_PAYMENT_REJECTED_TEMPLATE,
  DEFAULT_CLARIFICATION_TEMPLATE,
  AVAILABLE_TEMPLATE_VARIABLES,
  renderEmailTemplate,
  htmlToPlainText,
} from "@/lib/email/template-engine";
import { recordAuditLog } from "@/lib/admin/audit";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";
import { invalidateCachePrefix } from "@/lib/cache/ttl-cache";
import { getEmailProvider } from "@/lib/email";
import { EMAIL_THEME_PRESETS } from "@/lib/email/theme";
import { getActiveEmailTheme, saveActiveEmailTheme } from "@/lib/email/theme-server";
import { resolveAppBaseUrl } from "@/lib/url";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  const defaults = [
    { id: "builtin-ticket-confirmed", event_id: null, is_default: true, is_active: true, ...DEFAULT_TICKET_CONFIRMATION_TEMPLATE },
    { id: "builtin-payment-rejected", event_id: null, is_default: true, is_active: true, ...DEFAULT_PAYMENT_REJECTED_TEMPLATE },
    { id: "builtin-clarification", event_id: null, is_default: true, is_active: true, ...DEFAULT_CLARIFICATION_TEMPLATE },
  ];

  const activeTheme = await getActiveEmailTheme();

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        templates: defaults,
        variables: AVAILABLE_TEMPLATE_VARIABLES,
        theme: activeTheme,
        presets: EMAIL_THEME_PRESETS,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get("eventId");

    let query = supabase
      .from("email_templates")
      .select("*, events(id, title)")
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });

    if (eventId && eventId !== "ALL") {
      query = query.or(`event_id.eq.${eventId},event_id.is.null`);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json(
        {
          templates: defaults,
          variables: AVAILABLE_TEMPLATE_VARIABLES,
          theme: activeTheme,
          presets: EMAIL_THEME_PRESETS,
          migrationRequired: true,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        templates: data && data.length > 0 ? data : defaults,
        variables: AVAILABLE_TEMPLATE_VARIABLES,
        theme: activeTheme,
        presets: EMAIL_THEME_PRESETS,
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

  try {
    const body = await request.json();

    if (body.action === "save_theme") {
      if (!isSupabaseConfigured()) {
        return NextResponse.json({ error: "Database not configured." }, { status: 400 });
      }
      const savedTheme = await saveActiveEmailTheme(body.theme || {}, auth.ctx.username);
      void recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: "EMAIL_THEME_UPDATED",
        entityType: "app_settings",
        afterState: savedTheme,
        ipAddress: auth.ctx.ipAddress,
      });
      return NextResponse.json({
        success: true,
        theme: savedTheme,
        message: "Default email theme saved and activated for all outgoing emails.",
      });
    }

    if (body.action === "preview" || body.action === "send_test_preview") {
      const themeToUse = body.theme || (await getActiveEmailTheme());
      const badgeStyle =
        body.templateKey === "PAYMENT_REJECTED"
          ? "danger"
          : body.templateKey === "CLARIFICATION_REQUEST"
            ? "warning"
            : "success";
      const badgeText =
        body.templateKey === "PAYMENT_REJECTED"
          ? "Payment Verification Failed"
          : body.templateKey === "CLARIFICATION_REQUEST"
            ? "Clarification Requested"
            : themeToUse.defaultBadgeText || "✓ PAYMENT VERIFIED · TICKET CONFIRMED";

      const isTestSend = body.action === "send_test_preview";
      const previewOrigin = isTestSend ? resolveAppBaseUrl(request) : undefined;
      const rendered = renderEmailTemplate({
        subject: body.subject || DEFAULT_TICKET_CONFIRMATION_TEMPLATE.subject,
        bodyText: body.bodyText || DEFAULT_TICKET_CONFIRMATION_TEMPLATE.body_text,
        bodyHtml: body.bodyHtml || null,
        variables: {
          event_name: body.eventName || "Netflix N Build — Serverless Streaming on AWS",
          attendee_name: "Devansh Joshi",
          registration_id: "REG26-ESWP7W",
          ticket_id: "AWS26-L7P8C2",
          pass_category: "Workshop Pass",
          event_date: "27 Dec 2026",
          event_time: "9:00 AM Onwards",
          event_venue: "LJIET Innovation Lab 302, Ahmedabad",
          payment_amount: "INR 249.00",
          upi_transaction_id: "432198765432",
          pass_url: `${resolveAppBaseUrl(request)}/pass/sample`,
          rejection_reason: "Transaction ID not matched in statement.",
          clarification_note: "Please upload clear UPI UTR screenshot.",
        },
        badgeText,
        badgeStyle,
        theme: themeToUse,
        mailStyleOverride: body.mailStyle,
        baseAppUrl: previewOrigin,
      });

      if (body.action === "send_test_preview") {
        const toEmail = String(body.testEmail || "").trim();
        if (!toEmail || !toEmail.includes("@")) {
          return NextResponse.json({ error: "Valid recipient email address is required." }, { status: 400 });
        }
        const emailRes = await getEmailProvider().sendTemplatedEmail({
          toEmail,
          subject: `[Test Preview] ${rendered.subject}`,
          text: rendered.text,
          html: rendered.html,
        });
        if (!emailRes.success) {
          return NextResponse.json({ error: emailRes.error || "Failed to send test preview." }, { status: 500 });
        }
        return NextResponse.json({ success: true, message: `Test preview email sent to ${toEmail}!`, rendered });
      }

      return NextResponse.json({ rendered });
    }

    const { eventId, templateKey, name, subject, bodyText, bodyHtml, isDefault } = body;
    const resolvedBodyText =
      String(bodyText || "").trim() || (bodyHtml ? htmlToPlainText(String(bodyHtml)) : "");
    if (!name || !subject || (!resolvedBodyText && !bodyHtml)) {
      return NextResponse.json(
        { error: "Template name, subject, and body content are required." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const targetEventId = eventId && eventId !== "GLOBAL" ? eventId : null;
    const targetKey = templateKey || "TICKET_CONFIRMED";

    if (isDefault) {
      let resetQuery = supabase
        .from("email_templates")
        .update({ is_default: false })
        .eq("template_key", targetKey);
      resetQuery = targetEventId
        ? resetQuery.eq("event_id", targetEventId)
        : resetQuery.is("event_id", null);
      await resetQuery;
    }

    const { data: created, error } = await supabase
      .from("email_templates")
      .insert({
        event_id: targetEventId,
        template_key: targetKey,
        name: String(name).trim(),
        subject: String(subject).trim(),
        body_text: resolvedBodyText || " ",
        body_html: bodyHtml ? String(bodyHtml) : null,
        is_default: Boolean(isDefault),
        is_active: true,
      })
      .select("*, events(id, title)")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    invalidateCachePrefix("email-template:");

    void recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "EMAIL_TEMPLATE_CREATED",
      entityType: "email_template",
      entityId: created.id,
      eventId: targetEventId,
      ipAddress: auth.ctx.ipAddress,
    });

    return NextResponse.json({ success: true, template: created });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { id, name, subject, bodyText, bodyHtml, isDefault, isActive, eventId, templateKey } = body;
    if (!id) {
      return NextResponse.json({ error: "Template ID is required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    if (isDefault && templateKey) {
      const targetEventId = eventId && eventId !== "GLOBAL" ? eventId : null;
      let resetQuery = supabase
        .from("email_templates")
        .update({ is_default: false })
        .eq("template_key", templateKey);
      resetQuery = targetEventId
        ? resetQuery.eq("event_id", targetEventId)
        : resetQuery.is("event_id", null);
      await resetQuery;
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (name !== undefined) updates.name = String(name).trim();
    if (subject !== undefined) updates.subject = String(subject).trim();
    if (bodyText !== undefined) updates.body_text = String(bodyText);
    if (bodyHtml !== undefined) updates.body_html = bodyHtml ? String(bodyHtml) : null;
    if (isDefault !== undefined) updates.is_default = Boolean(isDefault);
    if (isActive !== undefined) updates.is_active = Boolean(isActive);

    const { data: updated, error } = await supabase
      .from("email_templates")
      .update(updates)
      .eq("id", id)
      .select("*, events(id, title)")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    invalidateCachePrefix("email-template:");

    void recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "EMAIL_TEMPLATE_UPDATED",
      entityType: "email_template",
      entityId: updated.id,
      eventId: updated.event_id,
      ipAddress: auth.ctx.ipAddress,
    });

    return NextResponse.json({ success: true, template: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Template ID required." }, { status: 400 });

    const supabase = createAdminClient();
    const { error } = await supabase.from("email_templates").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    invalidateCachePrefix("email-template:");
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
