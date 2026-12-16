import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import {
  getEventsList,
  CLOUDCRAFT_EVENT_SEED,
  DEFAULT_SCHEDULE,
  DEFAULT_INCLUSIONS,
  DEFAULT_FAQS,
} from "@/lib/event-config";
import { NO_STORE_HEADERS, revalidateAllEventRoutes } from "@/lib/cache-revalidate";
import { executeDatabaseCleanup } from "@/lib/services/database-cleanup";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";
export const revalidate = 0;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    const events = await getEventsList({ includeAllStatuses: true });
    return NextResponse.json(
      { success: true, events, source: "defaults" },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const events = await getEventsList({ includeAllStatuses: true });
    return NextResponse.json(
      { success: true, events, source: "database" },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load events" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 400 });
  }

  try {
    const body = await request.json();

    if (body?.action === "seed_cloudcraft") {
      const supabase = createAdminClient();
      const { data: existing } = await supabase
        .from("events")
        .select("*")
        .eq("slug", CLOUDCRAFT_EVENT_SEED.slug)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { success: true, event: existing, alreadyExists: true },
          { headers: NO_STORE_HEADERS }
        );
      }

      await supabase.from("events").update({ is_featured: false }).eq("is_featured", true);

      const { data: seededEvent, error: seedErr } = await supabase
        .from("events")
        .insert({
          slug: CLOUDCRAFT_EVENT_SEED.slug,
          title: CLOUDCRAFT_EVENT_SEED.title,
          subtitle: CLOUDCRAFT_EVENT_SEED.subtitle,
          category: CLOUDCRAFT_EVENT_SEED.category,
          description: CLOUDCRAFT_EVENT_SEED.description,
          tagline: CLOUDCRAFT_EVENT_SEED.tagline,
          eyebrow: CLOUDCRAFT_EVENT_SEED.eyebrow,
          event_date: CLOUDCRAFT_EVENT_SEED.eventDate,
          event_time: CLOUDCRAFT_EVENT_SEED.eventTime,
          venue_name: CLOUDCRAFT_EVENT_SEED.venueName,
          venue_location: CLOUDCRAFT_EVENT_SEED.venueLocation,
          venue_map_url: CLOUDCRAFT_EVENT_SEED.venueMapUrl,
          banner_image_url: CLOUDCRAFT_EVENT_SEED.bannerImageUrl,
          sales_start_at: CLOUDCRAFT_EVENT_SEED.salesStartAt,
          sales_end_at: CLOUDCRAFT_EVENT_SEED.salesEndAt,
          is_sales_active: true,
          status: "PUBLISHED",
          is_featured: true,
          total_capacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
          schedule_json: DEFAULT_SCHEDULE,
          inclusions_json: DEFAULT_INCLUSIONS,
          faqs_json: DEFAULT_FAQS,
          tracks_json: [],
          offers_json: [],
          has_food_option: true,
          food_options_json: CLOUDCRAFT_EVENT_SEED.foodOptions,
          collect_gender: true,
          extra_info: CLOUDCRAFT_EVENT_SEED.extraInfo,
          contact_email: CLOUDCRAFT_EVENT_SEED.contactEmail,
          contact_instagram: CLOUDCRAFT_EVENT_SEED.contactInstagram,
        })
        .select("*")
        .single();

      if (seedErr || !seededEvent) {
        throw new Error(seedErr?.message || "Failed to seed CloudCraft event.");
      }

      await supabase.from("pass_types").insert({
        event_id: seededEvent.id,
        name: CLOUDCRAFT_EVENT_SEED.passName,
        description: CLOUDCRAFT_EVENT_SEED.passDescription,
        price: CLOUDCRAFT_EVENT_SEED.price,
        capacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
        sold_count: 0,
        is_active: true,
      });

      revalidateAllEventRoutes(CLOUDCRAFT_EVENT_SEED.slug);
      return NextResponse.json(
        { success: true, event: seededEvent },
        { headers: NO_STORE_HEADERS }
      );
    }

    const {
      title,
      eventSubheading,
      slug,
      subtitle,
      category,
      description,
      eventDate,
      eventTime,
      venueName,
      venueLocation,
      venueMapUrl,
      bannerImageUrl,
      salesStartAt,
      salesEndAt,
      isSalesActive,
      status,
      isFeatured,
      totalCapacity,
      passName,
      price,
      earlyBirdPrice,
      earlyBirdSlots,
      earlyBirdStartsAt,
      earlyBirdDeadline,
      offers,
      passDescription,
      schedule,
      inclusions,
      faqs,
      tracks,
      hasFoodOption,
      foodOptions,
      collectGender,
      customFields,
      formConfig,
      extraInfo,
      passTypes,
      contactEmail,
      contactPhone,
      contactInstagram,
    } = body;

    if (!title || !eventDate) {
      return NextResponse.json({ error: "Event title and date are required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const cleanSlug = slugify(slug || title) + (slug ? "" : `-${Date.now().toString().slice(-4)}`);

    if (isFeatured) {
      await supabase.from("events").update({ is_featured: false }).eq("is_featured", true);
    }

    const { data: createdEvent, error: insertErr } = await supabase
      .from("events")
      .insert({
        slug: cleanSlug,
        title: title.trim(),
        subtitle: (subtitle || "").trim(),
        category: (category || "Cloud Ignite").trim(),
        description: (description || "").trim(),
        event_date: eventDate,
        event_time: (eventTime || "9:00 AM Onwards").trim(),
        venue_name: (venueName || "LJIET Auditorium").trim(),
        venue_location: (venueLocation || "").trim(),
        venue_map_url: (venueMapUrl || "https://maps.google.com").trim(),
        banner_image_url: (bannerImageUrl || "/assets/aws-banner.svg").trim(),
        sales_start_at: salesStartAt || new Date().toISOString(),
        sales_end_at: salesEndAt || `${eventDate}T23:59:59+05:30`,
        is_sales_active: isSalesActive !== false,
        status: status || "PUBLISHED",
        is_featured: Boolean(isFeatured),
        total_capacity: Number(totalCapacity || 200),
        schedule_json: Array.isArray(schedule) ? schedule : [],
        inclusions_json: Array.isArray(inclusions) ? inclusions : [],
        faqs_json: Array.isArray(faqs) ? faqs : [],
        tracks_json: Array.isArray(tracks) ? tracks : [],
        offers_json: Array.isArray(offers) ? offers : [],
        has_food_option: Boolean(hasFoodOption),
        food_options_json:
          Array.isArray(foodOptions) && foodOptions.length > 0 ? foodOptions : ["Regular", "Jain"],
        collect_gender: formConfig?.standardFields?.gender?.enabled !== undefined ? Boolean(formConfig.standardFields.gender.enabled) : collectGender !== false,
        custom_fields_json: formConfig && typeof formConfig === "object" ? formConfig : Array.isArray(customFields) ? customFields : [],
        ticket_design_json: eventSubheading
          ? { eventSubheading: String(eventSubheading).trim() }
          : {},
        extra_info: (extraInfo || "").trim(),
        contact_email: (contactEmail || "aws.sbg.ljiet@gmail.com").trim(),
        contact_phone: (contactPhone || "").trim(),
        contact_instagram: (contactInstagram || "@aws_sbg_ljiet").trim(),
      })
      .select("*")
      .single();

    if (insertErr || !createdEvent) {
      throw new Error(insertErr?.message || "Failed to create event.");
    }

    if (Array.isArray(passTypes) && passTypes.length > 0) {
      const tiersToInsert = passTypes.map((pt: any) => ({
        event_id: createdEvent.id,
        name: (pt.name || "Builder Pass").trim(),
        description: (pt.description || `Official pass for ${title.trim()}.`).trim(),
        price: Math.max(0, Number(pt.price ?? 0)),
        early_bird_price:
          pt.earlyBirdPrice !== "" && pt.earlyBirdPrice !== undefined && pt.earlyBirdPrice !== null
            ? Math.max(0, Number(pt.earlyBirdPrice))
            : null,
        early_bird_slots: Number(pt.earlyBirdSlots || 0),
        early_bird_starts_at: pt.earlyBirdStartsAt || null,
        early_bird_deadline: pt.earlyBirdDeadline || null,
        sales_start_at: pt.salesStartAt || null,
        sales_end_at: pt.salesEndAt || null,
        capacity: Number(pt.capacity || totalCapacity || 200),
        sold_count: 0,
        is_active: pt.isActive !== false,
      }));
      await supabase.from("pass_types").insert(tiersToInsert);
    } else {
      await supabase.from("pass_types").insert({
        event_id: createdEvent.id,
        name: (passName || "Builder Pass").trim(),
        description: (passDescription || `Official pass for ${title.trim()}.`).trim(),
        price: Math.max(0, Number(price ?? 0)),
        early_bird_price:
          earlyBirdPrice !== "" && earlyBirdPrice !== undefined && earlyBirdPrice !== null
            ? Math.max(0, Number(earlyBirdPrice))
            : null,
        early_bird_slots: Number(earlyBirdSlots || 0),
        early_bird_deadline: earlyBirdDeadline || null,
        capacity: Number(totalCapacity || 200),
        sold_count: 0,
        is_active: true,
      });
    }

    revalidateAllEventRoutes(cleanSlug);

    return NextResponse.json({ success: true, event: createdEvent }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to create event." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 400 });
  }

  try {
    const body = await request.json();

    if (body?.action === "seed_cloudcraft") {
      const supabase = createAdminClient();
      const { data: existing } = await supabase
        .from("events")
        .select("*")
        .eq("slug", CLOUDCRAFT_EVENT_SEED.slug)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { success: true, event: existing, alreadyExists: true },
          { headers: NO_STORE_HEADERS }
        );
      }

      await supabase.from("events").update({ is_featured: false }).eq("is_featured", true);

      const { data: seededEvent, error: seedErr } = await supabase
        .from("events")
        .insert({
          slug: CLOUDCRAFT_EVENT_SEED.slug,
          title: CLOUDCRAFT_EVENT_SEED.title,
          subtitle: CLOUDCRAFT_EVENT_SEED.subtitle,
          category: CLOUDCRAFT_EVENT_SEED.category,
          description: CLOUDCRAFT_EVENT_SEED.description,
          tagline: CLOUDCRAFT_EVENT_SEED.tagline,
          eyebrow: CLOUDCRAFT_EVENT_SEED.eyebrow,
          event_date: CLOUDCRAFT_EVENT_SEED.eventDate,
          event_time: CLOUDCRAFT_EVENT_SEED.eventTime,
          venue_name: CLOUDCRAFT_EVENT_SEED.venueName,
          venue_location: CLOUDCRAFT_EVENT_SEED.venueLocation,
          venue_map_url: CLOUDCRAFT_EVENT_SEED.venueMapUrl,
          banner_image_url: CLOUDCRAFT_EVENT_SEED.bannerImageUrl,
          sales_start_at: CLOUDCRAFT_EVENT_SEED.salesStartAt,
          sales_end_at: CLOUDCRAFT_EVENT_SEED.salesEndAt,
          is_sales_active: true,
          status: "PUBLISHED",
          is_featured: true,
          total_capacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
          schedule_json: DEFAULT_SCHEDULE,
          inclusions_json: DEFAULT_INCLUSIONS,
          faqs_json: DEFAULT_FAQS,
          tracks_json: [],
          offers_json: [],
          has_food_option: true,
          food_options_json: CLOUDCRAFT_EVENT_SEED.foodOptions,
          collect_gender: true,
          extra_info: CLOUDCRAFT_EVENT_SEED.extraInfo,
          contact_email: CLOUDCRAFT_EVENT_SEED.contactEmail,
          contact_instagram: CLOUDCRAFT_EVENT_SEED.contactInstagram,
        })
        .select("*")
        .single();

      if (seedErr || !seededEvent) {
        throw new Error(seedErr?.message || "Failed to seed CloudCraft event.");
      }

      await supabase.from("pass_types").insert({
        event_id: seededEvent.id,
        name: CLOUDCRAFT_EVENT_SEED.passName,
        description: CLOUDCRAFT_EVENT_SEED.passDescription,
        price: CLOUDCRAFT_EVENT_SEED.price,
        capacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
        sold_count: 0,
        is_active: true,
      });

      revalidateAllEventRoutes(CLOUDCRAFT_EVENT_SEED.slug);
      return NextResponse.json(
        { success: true, event: seededEvent },
        { headers: NO_STORE_HEADERS }
      );
    }

    const {
      id,
      title,
      eventSubheading,
      slug,
      subtitle,
      category,
      description,
      eventDate,
      eventTime,
      venueName,
      venueLocation,
      venueMapUrl,
      bannerImageUrl,
      salesStartAt,
      salesEndAt,
      isSalesActive,
      status,
      isFeatured,
      totalCapacity,
      hasFoodOption,
      foodOptions,
      collectGender,
      customFields,
      formConfig,
      extraInfo,
      tracks,
      offers,
      schedule,
      inclusions,
      faqs,
      contactEmail,
      contactPhone,
      contactInstagram,
      convenienceFee,
      taxRatePercent,
      taxLabel,
      taxApplyOn,
      passTypeId,
      passName,
      price,
      earlyBirdPrice,
      passTypes,
      deletePassTypeIds,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "Event ID is required." }, { status: 400 });
    }

    const supabase = createAdminClient();

    if (isFeatured === true) {
      await supabase.from("events").update({ is_featured: false }).neq("id", id);
    }

    const updatePayload: any = { updated_at: new Date().toISOString() };
    if (title !== undefined) updatePayload.title = title.trim();
    if (subtitle !== undefined) updatePayload.subtitle = subtitle.trim();
    if (category !== undefined) updatePayload.category = category.trim();
    if (description !== undefined) updatePayload.description = description.trim();
    if (eventDate !== undefined) updatePayload.event_date = eventDate;
    if (eventTime !== undefined) updatePayload.event_time = eventTime.trim();
    if (venueName !== undefined) updatePayload.venue_name = venueName.trim();
    if (venueLocation !== undefined) updatePayload.venue_location = venueLocation.trim();
    if (venueMapUrl !== undefined) updatePayload.venue_map_url = venueMapUrl.trim();
    if (bannerImageUrl !== undefined) updatePayload.banner_image_url = bannerImageUrl.trim() || "/assets/aws-banner.svg";
    if (salesStartAt !== undefined) updatePayload.sales_start_at = salesStartAt;
    if (salesEndAt !== undefined) updatePayload.sales_end_at = salesEndAt;
    if (isSalesActive !== undefined) updatePayload.is_sales_active = Boolean(isSalesActive);
    if (status !== undefined) updatePayload.status = status;
    if (isFeatured !== undefined) updatePayload.is_featured = Boolean(isFeatured);
    if (totalCapacity !== undefined) updatePayload.total_capacity = Number(totalCapacity);
    if (hasFoodOption !== undefined) updatePayload.has_food_option = Boolean(hasFoodOption);
    if (Array.isArray(foodOptions)) updatePayload.food_options_json = foodOptions;
    if (collectGender !== undefined) updatePayload.collect_gender = Boolean(collectGender);
    if (formConfig && typeof formConfig === "object") {
      updatePayload.custom_fields_json = formConfig;
      if (formConfig.standardFields?.gender?.enabled !== undefined) {
        updatePayload.collect_gender = Boolean(formConfig.standardFields.gender.enabled);
      }
    } else if (Array.isArray(customFields)) {
      updatePayload.custom_fields_json = customFields;
    }
    if (extraInfo !== undefined) updatePayload.extra_info = String(extraInfo);
    if (Array.isArray(tracks)) updatePayload.tracks_json = tracks;
    if (Array.isArray(offers)) updatePayload.offers_json = offers;
    if (Array.isArray(schedule)) updatePayload.schedule_json = schedule;
    if (Array.isArray(inclusions)) updatePayload.inclusions_json = inclusions;
    if (Array.isArray(faqs)) updatePayload.faqs_json = faqs;
    if (contactEmail !== undefined) updatePayload.contact_email = String(contactEmail).trim();
    if (contactPhone !== undefined) updatePayload.contact_phone = String(contactPhone).trim();
    if (contactInstagram !== undefined) updatePayload.contact_instagram = String(contactInstagram).trim();
    if (eventSubheading !== undefined) {
      const { data: existingEv } = await supabase
        .from("events")
        .select("ticket_design_json")
        .eq("id", id)
        .maybeSingle();
      const prevDesign =
        existingEv?.ticket_design_json && typeof existingEv.ticket_design_json === "object"
          ? existingEv.ticket_design_json
          : {};
      updatePayload.ticket_design_json = {
        ...prevDesign,
        eventSubheading: String(eventSubheading).trim(),
      };
    }
    if (convenienceFee !== undefined) updatePayload.convenience_fee = Math.max(0, Number(convenienceFee));
    if (taxRatePercent !== undefined) updatePayload.tax_rate_percent = Math.max(0, Number(taxRatePercent));
    if (taxLabel !== undefined) updatePayload.tax_label = String(taxLabel || "GST").trim();
    if (taxApplyOn !== undefined) {
      updatePayload.tax_apply_on = taxApplyOn === "FEE_ONLY" ? "FEE_ONLY" : "TICKET_AND_FEE";
    }

    const { data: updatedEvent, error } = await supabase
      .from("events")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      throw new Error(error.message);
    }

    if (updatePayload.title) {
      await supabase
        .from("passes")
        .update({ event_title: updatePayload.title })
        .eq("event_id", id);
    }

    // Legacy single-tier update
    if (passTypeId && (price !== undefined || passName !== undefined || earlyBirdPrice !== undefined)) {
      const ptPayload: any = { updated_at: new Date().toISOString() };
      if (passName !== undefined) ptPayload.name = passName.trim();
      if (price !== undefined) ptPayload.price = Math.max(0, Number(price));
      if (earlyBirdPrice !== undefined) {
        ptPayload.early_bird_price = earlyBirdPrice === null || earlyBirdPrice === "" ? null : Math.max(0, Number(earlyBirdPrice));
      }
      if (totalCapacity !== undefined) ptPayload.capacity = Number(totalCapacity);
      await supabase.from("pass_types").update(ptPayload).eq("id", passTypeId);
    }

    // Full multi-tier passTypes sync
    if (Array.isArray(deletePassTypeIds) && deletePassTypeIds.length > 0) {
      for (const delId of deletePassTypeIds) {
        const { count } = await supabase
          .from("bookings")
          .select("*", { count: "exact", head: true })
          .eq("pass_type_id", delId);
        if ((count || 0) > 0) {
          await supabase.from("pass_types").update({ is_active: false }).eq("id", delId);
        } else {
          await supabase.from("pass_types").delete().eq("id", delId);
        }
      }
    }

    if (Array.isArray(passTypes)) {
      for (const pt of passTypes) {
        const ebVal =
          pt.earlyBirdPrice !== undefined && pt.earlyBirdPrice !== null && pt.earlyBirdPrice !== ""
            ? Math.max(0, Number(pt.earlyBirdPrice))
            : null;
        const rowData = {
          event_id: id,
          name: (pt.name || "Builder Pass").trim(),
          description: (pt.description || "").trim(),
          price: Math.max(0, Number(pt.price ?? 0)),
          early_bird_price: ebVal,
          early_bird_slots: Number(pt.earlyBirdSlots || 0),
          early_bird_starts_at: pt.earlyBirdStartsAt || null,
          early_bird_deadline: pt.earlyBirdDeadline || null,
          sales_start_at: pt.salesStartAt || null,
          sales_end_at: pt.salesEndAt || null,
          capacity: Math.max(1, Number(pt.capacity || 100)),
          is_active: pt.isActive !== false,
          requires_approval: Boolean(pt.requiresApproval),
          updated_at: new Date().toISOString(),
        };

        if (pt.id && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(pt.id)) {
          await supabase.from("pass_types").update(rowData).eq("id", pt.id).eq("event_id", id);
        } else {
          await supabase.from("pass_types").insert({ ...rowData, sold_count: 0 });
        }
      }
    }

    revalidateAllEventRoutes(updatedEvent?.slug);

    return NextResponse.json({ success: true, event: updatedEvent }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to update event." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 400 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const force = searchParams.get("force") === "true";

    if (!id || !UUID_RE.test(id)) {
      return NextResponse.json(
        { error: "A valid database Event ID is required (built-in placeholder defaults cannot be deleted)." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { data: evRow, error: evLookupErr } = await supabase
      .from("events")
      .select("id, title, slug, status")
      .eq("id", id)
      .maybeSingle();

    if (evLookupErr) {
      throw new Error(evLookupErr.message);
    }
    if (!evRow) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const [
      { count: bookingsCount, error: bErr },
      { count: passesCount, error: pErr },
    ] = await Promise.all([
      supabase.from("bookings").select("id", { count: "exact", head: true }).eq("event_id", id),
      supabase.from("passes").select("id", { count: "exact", head: true }).eq("event_id", id),
    ]);

    if (bErr) throw new Error(bErr.message);
    if (pErr) throw new Error(pErr.message);

    const hasRecords = (bookingsCount || 0) > 0 || (passesCount || 0) > 0;

    if (hasRecords && !force) {
      const { error: archiveErr } = await supabase
        .from("events")
        .update({ status: "ARCHIVED", is_sales_active: false, updated_at: new Date().toISOString() })
        .eq("id", id);

      if (archiveErr) {
        throw new Error(archiveErr.message);
      }

      revalidateAllEventRoutes(evRow.slug);
      return NextResponse.json(
        {
          success: true,
          archived: true,
          alreadyArchived: evRow.status === "ARCHIVED",
          message: `Event archived because it has ${bookingsCount || 0} registration(s) and ${passesCount || 0} pass(es).`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (hasRecords && force) {
      await executeDatabaseCleanup({
        scope: "event",
        mode: "entire_event",
        eventId: id,
        includeAuditLogs: true,
        confirmText: "DELETE EVENT",
      });
      return NextResponse.json(
        { success: true, deleted: true, message: `"${evRow.title}" and all linked data permanently deleted.` },
        { headers: NO_STORE_HEADERS }
      );
    }

    // No bookings or passes: clean child setup tables then delete the event row explicitly checking errors
    await executeDatabaseCleanup({
      scope: "event",
      mode: "entire_event",
      eventId: id,
      includeAuditLogs: false,
      confirmText: "DELETE EVENT",
    });

    return NextResponse.json({ success: true, deleted: true }, { headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to delete event." }, { status: 500 });
  }
}
