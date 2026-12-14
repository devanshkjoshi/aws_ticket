import { NextResponse } from "next/server";
import {
  validateCredentials,
  signAdminSession,
  ADMIN_COOKIE_NAME,
} from "@/lib/admin/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { username, email, password } = body || {};

    const userIdentifier = username || email;

    if (!userIdentifier || !password) {
      return NextResponse.json(
        { error: "Please enter both username and password." },
        { status: 400 }
      );
    }

    const auth = await validateCredentials(userIdentifier, password);

    if (!auth) {
      return NextResponse.json(
        { error: "Invalid credentials. Please check your username and password." },
        { status: 401 }
      );
    }

    const sessionToken = await signAdminSession(auth.username, auth.role, auth.adminId);

    const redirectTo = auth.role === "scanner" ? "/admin/scanner" : "/admin";

    const response = NextResponse.json({
      success: true,
      role: auth.role,
      redirectTo,
      message: `Signed in as ${auth.role === "scanner" ? "Gate Management Team" : auth.role === "super_admin" ? "Super Admin" : "Organizer"}.`,
    });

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
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Authentication error occurred." },
      { status: 500 }
    );
  }
}
