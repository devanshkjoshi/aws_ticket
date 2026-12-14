import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { invalidateSmtpCache } from "@/lib/email/smtp";

export async function GET() {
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
        from_email: "aws.sbg.ljiet@gmail.com",
        reply_to: "aws.sbg.ljiet@gmail.com",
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
  try {
    const body = await request.json();
    const { host, port, secure, username, password, from_name, from_email, reply_to, is_active } = body;

    const supabase = createAdminClient();

    const updateData: any = {
      host: host || "smtp.gmail.com",
      port: parseInt(port || "587", 10),
      secure: Boolean(secure),
      username: username || "",
      from_name: from_name || "AWS Student Builder Group - LJIET",
      from_email: from_email || "",
      reply_to: reply_to || null,
      is_active: is_active ?? true,
      updated_at: new Date().toISOString(),
    };

    // Only update password if a new one is explicitly entered
    if (password && password.trim() && !password.includes("••••")) {
      updateData.password_encrypted = password.trim();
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
