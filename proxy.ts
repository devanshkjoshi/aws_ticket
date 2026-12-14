import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";
import { getAdminSession, ADMIN_COOKIE_NAME } from "@/lib/admin/auth";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Admin Page Protection with RBAC
  if (pathname.startsWith("/admin")) {
    const sessionCookie = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const session = await getAdminSession(sessionCookie);

    if (pathname === "/admin/login") {
      if (session) {
        const destination = session.role === "scanner" ? "/admin/scanner" : "/admin";
        return NextResponse.redirect(new URL(destination, request.url));
      }
      return NextResponse.next();
    }

    if (!session) {
      const loginUrl = new URL("/admin/login", request.url);
      if (pathname !== "/admin") {
        loginUrl.searchParams.set("redirect", pathname);
      }
      return NextResponse.redirect(loginUrl);
    }

    if (session.role === "scanner" && pathname !== "/admin/scanner") {
      return NextResponse.redirect(new URL("/admin/scanner", request.url));
    }
  }

  // 2. Admin API Protection with RBAC
  if (pathname.startsWith("/api/admin")) {
    if (!pathname.startsWith("/api/admin/auth")) {
      const sessionCookie = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
      const session = await getAdminSession(sessionCookie);

      if (!session) {
        return NextResponse.json(
          { error: "Unauthorized. Admin session required." },
          { status: 401 }
        );
      }

      if (session.role === "scanner") {
        return NextResponse.json(
          { error: "Forbidden. Organizer privileges required." },
          { status: 403 }
        );
      }
    }
  }

  const hasSupabaseSession = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-"));

  if (
    hasSupabaseSession ||
    pathname.startsWith("/account") ||
    pathname.startsWith("/portal") ||
    pathname.startsWith("/checkout")
  ) {
    return await updateSession(request);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|assets|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
