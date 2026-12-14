import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession, ADMIN_COOKIE_NAME } from "@/lib/admin/auth";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = await getAdminSession(token);

  if (!session) {
    return NextResponse.json({ authenticated: false, role: null }, { status: 200 });
  }

  return NextResponse.json({
    authenticated: true,
    adminId: session.adminId || null,
    role: session.role,
    username: session.username,
  });
}
