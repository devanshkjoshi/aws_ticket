import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ logs: [], total: 0 }, { headers: NO_STORE_HEADERS });
  }

  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get("eventId") || "ALL";
    const action = searchParams.get("action") || "ALL";
    const search = (searchParams.get("search") || "").trim();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(10, parseInt(searchParams.get("pageSize") || "40", 10) || 40));

    let query = supabase
      .from("audit_logs")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });

    if (eventId && eventId !== "ALL") {
      query = query.eq("event_id", eventId);
    }
    if (action && action !== "ALL") {
      query = query.eq("action", action);
    }
    if (search) {
      const safe = search.replace(/[%_]/g, "");
      query = query.or(
        `action.ilike.%${safe}%,entity_type.ilike.%${safe}%,admin_username.ilike.%${safe}%,entity_id.ilike.%${safe}%`
      );
    }

    const from = (page - 1) * pageSize;
    const { data, count, error } = await query.range(from, from + pageSize - 1);

    if (error) {
      return NextResponse.json({ logs: [], total: 0, error: error.message }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      {
        logs: data || [],
        total: count || 0,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil((count || 0) / pageSize)),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
