import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { invalidateSmtpCache } from "@/lib/email/smtp";
import { requireAdminContext } from "@/lib/admin/session";
import { encryptSecret } from "@/lib/security/crypto";

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const supabase = createAdminClient();
    const { data: settings } = await supabase
      .from("email_settings")
      .select("id, host, port, secure, username, from_name, from_email, reply_to, is_active, last_tested_at, last_status, last_error, total_sent, updated_at")
      .limit(1)
      .maybeSingle();

    // Mask password, never return raw password to client
    return NextResponse.json({
      settings: settings || {
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        username: "",
        hasPassword: false,
        from_name: "AWS Student Builder Group - LJIET",
        from_email: "",
        reply_to: "",
        is_active: true,
        last_status: "DISCONNECTED",
        total_sent: 0,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { host, port, secure, username, password, from_name, from_email, reply_to, is_active } = body;

    const supabase = createAdminClient();

    const parsedPort = parseInt(String(port || "587"), 10) || 587;
    const updateData: any = {
      host: String(host || "smtp.gmail.com").trim(),
      port: parsedPort,
      secure: parsedPort === 465 ? true : Boolean(secure),
      username: String(username || "").trim(),
      from_name: String(from_name || "AWS Student Builder Group - LJIET").trim(),
      from_email: String(from_email || "").trim(),
      reply_to: String(reply_to || "").trim() || null,
      is_active: is_active ?? true,
      updated_at: new Date().toISOString(),
    };

    // Only update password if a new one is explicitly entered; encrypt at rest
    if (password && password.trim() && !password.includes("••••")) {
      updateData.password_encrypted = encryptSecret(password.trim());
    }

    const { data: existing } = await supabase
      .from("email_settings")
      .select("id")
      .limit(1)
      .maybeSingle();

    if (existing) {
      await supabase.from("email_settings").update(updateData).eq("id", existing.id);
    } else {
      await supabase.from("email_settings").insert(updateData);
    }

    invalidateSmtpCache();
    return NextResponse.json({ success: true, message: "Email settings saved." });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
