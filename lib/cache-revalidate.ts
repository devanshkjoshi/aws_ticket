import { revalidatePath, revalidateTag } from "next/cache";

export const EVENTS_CACHE_TAG = "events-catalog";

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
} as const;

/** Revalidate public & portal routes immediately after an admin mutation. */
export function revalidateAllEventRoutes(slug?: string | null) {
  try {
    revalidateTag(EVENTS_CACHE_TAG, { expire: 0 });
    revalidatePath("/", "layout");
    revalidatePath("/event-details");
    revalidatePath("/about");
    revalidatePath("/faq");
    revalidatePath("/contact");
    revalidatePath("/booking");
    revalidatePath("/portal");
    revalidatePath("/admin");
    revalidatePath("/admin/events");
    if (slug) {
      revalidatePath(`/events/${slug}`);
    }
  } catch {
    // Non-fatal in non-request contexts
  }
}
