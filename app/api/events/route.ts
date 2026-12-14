import { NextResponse } from "next/server";
import { getEventsList } from "@/lib/event-config";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const events = await getEventsList();
    return NextResponse.json({ success: true, events }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load events." },
      { status: 500 }
    );
  }
}
