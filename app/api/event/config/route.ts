import { NextResponse } from "next/server";
import { getEventConfig } from "@/lib/event-config";

// Live public event config (zero cache for instant admin propagation)
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const config = await getEventConfig();
    return NextResponse.json({ success: true, config });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load event configuration" },
      { status: 500 }
    );
  }
}

