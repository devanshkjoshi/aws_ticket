import { NextResponse } from "next/server";
import { getEventBySlugOrId } from "@/lib/event-config";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const event = await getEventBySlugOrId(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ success: true, event }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load event details." },
      { status: 500 }
    );
  }
}
