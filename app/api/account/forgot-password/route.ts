import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getEmailProvider } from "@/lib/email";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database / Auth not configured." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const reqOrigin = request.headers.get("origin");
    const appOrigin = (
      reqOrigin && !reqOrigin.includes("undefined")
        ? reqOrigin
        : process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app"
    ).replace(/\/+$/, "");

    const supabase = createAdminClient();
    const { data, error } = await supabase.auth.admin.generateLink({
      type: "recovery",
      email,
      options: {
        redirectTo: `${appOrigin}/account/reset-password`,
      },
    });

    if (error || !data?.properties?.hashed_token) {
      // Do not leak whether email exists; return generic success if user not found
      if (error?.message?.toLowerCase().includes("not found") || error?.message?.toLowerCase().includes("unable")) {
        return NextResponse.json(
          {
            success: true,
            message: "If an account exists for that email, a password reset link has been sent.",
          },
          { headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { error: error?.message || "Could not generate reset link." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const resetUrl = `${appOrigin}/account/reset-password?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=recovery`;
    const mailRes = await getEmailProvider().sendPasswordResetEmail(email, resetUrl);

    if (!mailRes.success) {
      return NextResponse.json(
        {
          error:
            mailRes.error ||
            "SMTP email is not configured on the server yet. Please configure SMTP in Admin Settings.",
        },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Password reset link sent! Check your inbox (and Spam/Promotions folder).",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to send password reset email." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
