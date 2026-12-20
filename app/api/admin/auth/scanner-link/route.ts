import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import {
  ADMIN_COOKIE_NAME,
  signAdminSession,
  signScannerQuickLoginToken,
  verifyScannerQuickLoginToken,
} from "@/lib/admin/auth";
import { generateBrandedScannerQrPng } from "@/lib/qr/generate-scanner-qr";
import { recordAuditLog } from "@/lib/admin/audit";
import { resolveAppBaseUrl } from "@/lib/url";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/auth/scanner-link?token=...
 * Consumes a signed, expiring scanner quick-login link, sets a `scanner` session cookie
 * immediately, and redirects directly to `/admin/scanner`.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const payload = await verifyScannerQuickLoginToken(token);

  if (!payload) {
    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("redirect", "/admin/scanner");
    loginUrl.searchParams.set("error", "link_expired");
    return NextResponse.redirect(loginUrl);
  }

  // Re-verify active database scanner account when backed by DB so deactivated accounts fail closed
  if (isSupabaseConfigured() && payload.adminId) {
    try {
      const supabase = createAdminClient();
      const { data: user } = await supabase
        .from("admin_users")
        .select("id, username, role, is_active")
        .eq("id", payload.adminId)
        .maybeSingle();

      if (!user || !user.is_active || user.role !== "scanner") {
        const loginUrl = new URL("/admin/login", request.url);
        loginUrl.searchParams.set("redirect", "/admin/scanner");
        loginUrl.searchParams.set("error", "link_expired");
        return NextResponse.redirect(loginUrl);
      }
    } catch {
      // Fail closed if database check errors unexpectedly
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("redirect", "/admin/scanner");
      loginUrl.searchParams.set("error", "link_expired");
      return NextResponse.redirect(loginUrl);
    }
  }

  const remainingMs = Math.max(60_000, payload.exp - Date.now());
  const sessionToken = await signAdminSession(
    payload.username,
    "scanner",
    payload.adminId || null,
    remainingMs
  );

  const destination = new URL("/admin/scanner", request.url);
  const response = NextResponse.redirect(destination);
  const isHttps =
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https";

  response.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: sessionToken,
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(remainingMs / 1000),
  });

  return response;
}

/**
 * POST /api/admin/auth/scanner-link
 * Admin/Organizer-only endpoint to mint a signed quick-login link + branded AWS SBG QR PNG
 * locked strictly to the `scanner` role.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const {
      userId,
      username,
      expiresInHours = 24,
    } = body || {};

    let targetAdminId: string | null = null;
    let targetUsername = String(username || "").trim();

    if (isSupabaseConfigured() && userId && !String(userId).startsWith("env")) {
      const supabase = createAdminClient();
      const { data: user, error } = await supabase
        .from("admin_users")
        .select("id, username, role, is_active")
        .eq("id", String(userId).trim())
        .maybeSingle();

      if (error || !user) {
        return NextResponse.json(
          { error: "Scanner user not found." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      if (!user.is_active) {
        return NextResponse.json(
          { error: "Cannot generate quick-login link for an inactive user." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (user.role !== "scanner") {
        return NextResponse.json(
          { error: "Quick-login QR links can only be generated for Gate Scanner accounts." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      targetAdminId = user.id;
      targetUsername = user.username;
    } else {
      targetUsername =
        targetUsername || (process.env.SCANNER_USERNAME || "scanner").trim();
    }

    const { token, expiresAtIso } = await signScannerQuickLoginToken({
      username: targetUsername,
      adminId: targetAdminId,
      expiresInHours: Number(expiresInHours) || 24,
    });

    const baseAppUrl = resolveAppBaseUrl(request);
    const quickLoginUrl = `${baseAppUrl}/api/admin/auth/scanner-link?token=${encodeURIComponent(token)}`;
    const qrPngBuf = await generateBrandedScannerQrPng({
      quickLoginUrl,
      usernameLabel: targetUsername,
    });
    const qrDataUrl = `data:image/png;base64,${qrPngBuf.toString("base64")}`;

    await recordAuditLog({
      adminId: auth.ctx.adminId,
      adminUsername: auth.ctx.username,
      adminRole: auth.ctx.role,
      action: "SCANNER_QUICK_LOGIN_GENERATED",
      entityType: "admin_user",
      entityId: targetAdminId || targetUsername,
      details: {
        scannerUsername: targetUsername,
        expiresInHours: Number(expiresInHours) || 24,
        expiresAtIso,
      },
      ipAddress: auth.ctx.ipAddress,
    });

    return NextResponse.json(
      {
        success: true,
        quickLoginUrl,
        qrDataUrl,
        username: targetUsername,
        expiresAtIso,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to generate scanner quick-login link." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
