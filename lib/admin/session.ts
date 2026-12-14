import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  getAdminSession,
  type AdminRole,
  type AdminSession,
} from "./auth";

export interface AuthenticatedAdminContext {
  session: AdminSession;
  adminId: string | null;
  username: string;
  role: AdminRole;
  ipAddress: string;
}

export function extractClientIp(request?: Request): string {
  if (!request) return "unknown";
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") || "unknown";
}

/**
 * Enforces admin authentication + RBAC inside API route handlers (defense-in-depth).
 * By default allows organizer & super_admin; excludes scanner unless explicitly allowed.
 */
export async function requireAdminContext(
  request?: Request,
  allowedRoles: AdminRole[] = ["super_admin", "organizer"]
): Promise<
  | { ok: true; ctx: AuthenticatedAdminContext }
  | { ok: false; response: NextResponse }
> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const session = await getAdminSession(token);

  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized. Admin authentication required." },
        { status: 401 }
      ),
    };
  }

  if (!allowedRoles.includes(session.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden. Insufficient role permissions." },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    ctx: {
      session,
      adminId: session.adminId || null,
      username: session.username,
      role: session.role,
      ipAddress: extractClientIp(request),
    },
  };
}
