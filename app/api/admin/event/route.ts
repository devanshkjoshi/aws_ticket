import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getAdminSession, ADMIN_COOKIE_NAME } from "@/lib/admin/auth";
import { DEFAULT_EVENT_CONFIG } from "@/lib/event-config";
import { NO_STORE_HEADERS, revalidateAllEventRoutes } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function requireOrganizerSession() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const session = await getAdminSession(sessionCookie);

  if (!session || session.role !== "organizer") {
    return null;
  }
  return session;
}

/**
 * Global Website & Chapter Settings API (`event_settings`).
 * Event-specific fields (dates, venues, pricing, passes, schedules, FAQs, tracks)
 * are managed per-event via `/api/admin/events` in the Events Catalog.
 */
export async function GET() {
  const session = await requireOrganizerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Forbidden. Organizer privileges required." },
      { status: 403 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      success: true,
      source: "defaults",
      settings: {
        eventName: DEFAULT_EVENT_CONFIG.eventName,
        edition: DEFAULT_EVENT_CONFIG.edition,
        tagline: DEFAULT_EVENT_CONFIG.tagline,
        eyebrow: DEFAULT_EVENT_CONFIG.eyebrow,
        bannerImageUrl: DEFAULT_EVENT_CONFIG.bannerImageUrl,
        contactEmail: DEFAULT_EVENT_CONFIG.contactEmail,
        contactPhone: DEFAULT_EVENT_CONFIG.contactPhone,
        contactInstagram: DEFAULT_EVENT_CONFIG.contactInstagram,
      },
    });
  }

  try {
    const supabase = createAdminClient();
    const { data: row } = await supabase
      .from("event_settings")
      .select("*")
      .limit(1)
      .maybeSingle();

    return NextResponse.json(
      {
        success: true,
        source: "database",
        settings: {
          eventName: row?.event_name || DEFAULT_EVENT_CONFIG.eventName,
          edition: row?.edition || DEFAULT_EVENT_CONFIG.edition,
          tagline: row?.tagline || DEFAULT_EVENT_CONFIG.tagline,
          eyebrow: row?.eyebrow || DEFAULT_EVENT_CONFIG.eyebrow,
          bannerImageUrl: row?.banner_image_url || DEFAULT_EVENT_CONFIG.bannerImageUrl,
          contactEmail: row?.contact_email || DEFAULT_EVENT_CONFIG.contactEmail,
          contactPhone: row?.contact_phone || DEFAULT_EVENT_CONFIG.contactPhone,
          contactInstagram: row?.contact_instagram || DEFAULT_EVENT_CONFIG.contactInstagram,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load global website settings." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await requireOrganizerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Forbidden. Organizer privileges required." },
      { status: 403 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not connected." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const {
      eventName,
      edition,
      tagline,
      eyebrow,
      bannerImageUrl,
      contactEmail,
      contactPhone,
      contactInstagram,
    } = body;

    const supabase = createAdminClient();
    const globalPayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (eventName !== undefined) globalPayload.event_name = String(eventName).trim();
    if (edition !== undefined) globalPayload.edition = String(edition).trim();
    if (tagline !== undefined) globalPayload.tagline = String(tagline).trim();
    if (eyebrow !== undefined) globalPayload.eyebrow = String(eyebrow).trim();
    if (bannerImageUrl !== undefined) {
      globalPayload.banner_image_url = String(bannerImageUrl).trim() || "/assets/aws-banner.svg";
    }
    if (contactEmail !== undefined) globalPayload.contact_email = String(contactEmail).trim();
    if (contactPhone !== undefined) globalPayload.contact_phone = String(contactPhone).trim();
    if (contactInstagram !== undefined) {
      globalPayload.contact_instagram = String(contactInstagram).trim();
    }

    const { data: existingSettings } = await supabase
      .from("event_settings")
      .select("id")
      .limit(1)
      .maybeSingle();

    if (existingSettings?.id) {
      await supabase
        .from("event_settings")
        .update(globalPayload)
        .eq("id", existingSettings.id);
    } else {
      await supabase.from("event_settings").insert(globalPayload);
    }

    revalidateAllEventRoutes();

    return NextResponse.json(
      {
        success: true,
        message: "Global website branding, banner & contact settings saved successfully.",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update global website settings." },
      { status: 500 }
    );
  }
}
