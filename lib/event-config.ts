import { unstable_cache } from "next/cache";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import {
  CLOUDCRAFT_EVENT_SEED,
  CLOUDCRAFT_DEFAULT_SCHEDULE,
  CLOUDCRAFT_DEFAULT_FAQS,
  CLOUDCRAFT_DEFAULT_INCLUSIONS,
} from "@/lib/cloudcraft-seed";

export { CLOUDCRAFT_EVENT_SEED };

const EVENTS_CACHE_TAG = "events-catalog";

export interface ScheduleItem {
  time: string;
  title: string;
  desc: string;
  track?: string;
  awsService?: string;
  level?: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface InclusionItem {
  title: string;
  subtitle?: string;
  icon?: string;
}

export interface EventTrackItem {
  name: string;
  badge?: string;
  description?: string;
  price?: number | null;
}

export type CustomFieldType =
  | "text"
  | "textarea"
  | "number"
  | "email"
  | "url"
  | "date"
  | "select"
  | "radio"
  | "checkbox";

export interface CustomFieldDefinition {
  id: string;
  label: string;
  type: CustomFieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

export interface StandardFieldSetting {
  enabled: boolean;
  required: boolean;
  label: string;
  placeholder?: string;
  mode?: "branch_dropdown" | "text";
}

export interface BookingFormConfig {
  formTitle?: string;
  formSubtitle?: string;
  submitButtonText?: string;
  enableCoupons?: boolean;
  requireRulesAgreement?: boolean;
  standardFields: {
    fullName: StandardFieldSetting;
    email: StandardFieldSetting;
    gender: StandardFieldSetting;
    department: StandardFieldSetting;
    enrollmentId: StandardFieldSetting;
    mobileNumber: StandardFieldSetting;
  };
  customFields: CustomFieldDefinition[];
}

export const DEFAULT_BOOKING_FORM_CONFIG: BookingFormConfig = {
  formTitle: "",
  formSubtitle: "",
  submitButtonText: "",
  enableCoupons: true,
  requireRulesAgreement: true,
  standardFields: {
    fullName: { enabled: true, required: true, label: "Full Name", placeholder: "Riya Patel" },
    email: { enabled: true, required: true, label: "Email Address", placeholder: "riya@example.com" },
    gender: { enabled: true, required: true, label: "Gender" },
    department: {
      enabled: true,
      required: true,
      label: "Branch / Department",
      placeholder: "e.g. Computer Engineering / Organization",
      mode: "branch_dropdown",
    },
    enrollmentId: {
      enabled: true,
      required: true,
      label: "Attendee / Enrollment ID",
      placeholder: "AWS-2026-01 or Roll No.",
    },
    mobileNumber: {
      enabled: true,
      required: true,
      label: "Mobile Number",
      placeholder: "98765 43210",
    },
  },
  customFields: [],
};

export function parseBookingFormConfig(
  rawCustomFieldsJson: any,
  collectGender?: boolean
): BookingFormConfig {
  const base = DEFAULT_BOOKING_FORM_CONFIG;
  const genderEnabledDefault = collectGender !== false;

  if (Array.isArray(rawCustomFieldsJson)) {
    return {
      ...base,
      standardFields: {
        ...base.standardFields,
        gender: { ...base.standardFields.gender, enabled: genderEnabledDefault },
      },
      customFields: rawCustomFieldsJson,
    };
  }

  if (rawCustomFieldsJson && typeof rawCustomFieldsJson === "object") {
    const sf = rawCustomFieldsJson.standardFields || {};
    const genderEnabled =
      sf.gender?.enabled !== undefined ? Boolean(sf.gender.enabled) : genderEnabledDefault;
    return {
      formTitle: typeof rawCustomFieldsJson.formTitle === "string" ? rawCustomFieldsJson.formTitle : "",
      formSubtitle:
        typeof rawCustomFieldsJson.formSubtitle === "string" ? rawCustomFieldsJson.formSubtitle : "",
      submitButtonText:
        typeof rawCustomFieldsJson.submitButtonText === "string"
          ? rawCustomFieldsJson.submitButtonText
          : "",
      enableCoupons: rawCustomFieldsJson.enableCoupons !== false,
      requireRulesAgreement: rawCustomFieldsJson.requireRulesAgreement !== false,
      standardFields: {
        fullName: { ...base.standardFields.fullName, ...(sf.fullName || {}), enabled: true, required: true },
        email: { ...base.standardFields.email, ...(sf.email || {}), enabled: true, required: true },
        gender: { ...base.standardFields.gender, ...(sf.gender || {}), enabled: genderEnabled },
        department: { ...base.standardFields.department, ...(sf.department || {}) },
        enrollmentId: { ...base.standardFields.enrollmentId, ...(sf.enrollmentId || {}) },
        mobileNumber: { ...base.standardFields.mobileNumber, ...(sf.mobileNumber || {}) },
      },
      customFields: Array.isArray(rawCustomFieldsJson.customFields)
        ? rawCustomFieldsJson.customFields
        : [],
    };
  }

  return {
    ...base,
    standardFields: {
      ...base.standardFields,
      gender: { ...base.standardFields.gender, enabled: genderEnabledDefault },
    },
  };
}

export interface TimedOfferItem {
  id: string;
  title: string;
  badge?: string;
  discountType: "FIXED_PRICE" | "PERCENT" | "FLAT";
  discountValue: number;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  passTypeId?: string | null;
}

export interface EventPassTier {
  id: string;
  eventId: string;
  name: string;
  description: string;
  price: number;
  effectivePrice: number;
  capacity: number;
  soldCount: number;
  remaining: number;
  isActive: boolean;
  requiresApproval?: boolean;
  salesStartAt?: string | null;
  salesEndAt?: string | null;
  salesStatus?: "OPEN" | "UPCOMING" | "ENDED" | "SOLD_OUT" | "INACTIVE";
  earlyBird?: {
    enabled: boolean;
    price: number;
    regularPrice: number;
    discountAmount: number;
    slots: number;
    claimed: number;
    remainingSlots: number;
    startsAt?: string | null;
    deadline: string | null;
    isActive: boolean;
  };
  activeOffer?: {
    id: string;
    title: string;
    badge: string;
    regularPrice: number;
    offerPrice: number;
    savings: number;
    endsAt?: string | null;
  } | null;
}

export interface AwsEventItem {
  id: string;
  slug: string;
  title: string;
  eventSubheading?: string;
  subtitle: string;
  ticketDesign?: {
    eventSubheading?: string;
    accentColor?: string;
    secondaryColor?: string;
    organizerBranding?: string;
    bannerSubtitle?: string;
    footerNote?: string;
  } | null;
  category: string;
  description: string;
  tagline: string;
  eyebrow: string;
  eventDate: string;
  eventTime: string;
  venueName: string;
  venueLocation: string;
  venueMapUrl: string;
  bannerImageUrl: string;
  salesStartAt: string;
  salesEndAt: string;
  isSalesActive: boolean;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  isFeatured: boolean;
  totalCapacity: number;
  soldCount: number;
  availablePasses: number;
  lowestPrice: number;
  passTypes: EventPassTier[];
  schedule: ScheduleItem[];
  faqs: FaqItem[];
  inclusions: InclusionItem[];
  tracks: EventTrackItem[];
  hasFoodOption: boolean;
  foodOptions: string[];
  collectGender: boolean;
  customFields: CustomFieldDefinition[];
  formConfig?: BookingFormConfig;
  offers?: TimedOfferItem[];
  extraInfo: string;
  contactEmail: string;
  contactPhone: string;
  contactInstagram: string;
  convenienceFee?: number;
  taxRatePercent?: number;
  taxLabel?: string;
  taxApplyOn?: "TICKET_AND_FEE" | "FEE_ONLY" | string;
  formattedDate: {
    short: string;
    full: string;
    weekday: string;
    dayMonth: string;
    dateFull: string;
    passFormat: string;
  };
  countdownTarget: string;
}

export interface EarlyBirdConfig {
  enabled: boolean;
  earlyBirdPrice: number;
  regularPrice: number;
  discountAmount: number;
  slots: number;
  claimed: number;
  remainingSlots: number;
  deadline: string;
  isActive: boolean;
  badgeText: string;
}

export interface EventConfig {
  eventName: string;
  edition: string;
  tagline: string;
  eyebrow: string;
  eventDate: string;
  eventTime: string;
  venueName: string;
  venueLocation: string;
  venueMapUrl: string;
  bannerImageUrl: string;
  contactEmail: string;
  contactPhone: string;
  contactInstagram: string;
  salesStartAt: string;
  salesEndAt: string;
  isSalesActive: boolean;
  totalCapacity: number;
  price: number;
  passName: string;
  passDescription: string;
  soldCount: number;
  availablePasses: number;
  earlyBird: EarlyBirdConfig;
  schedule: ScheduleItem[];
  faqs: FaqItem[];
  inclusions: InclusionItem[];
  formattedDate: {
    short: string;
    full: string;
    weekday: string;
    dayMonth: string;
    dateFull: string;
    passFormat: string;
  };
  countdownTarget: string;
}

const AWS_EVENT_KEYWORDS = [
  "aws",
  "amazon",
  "bedrock",
  "lambda",
  "eks",
  "fargate",
  "s3",
  "ec2",
  "iam",
  "cloud",
  "serverless",
  "gameday",
  "well-architected",
  "dynamodb",
  "eventbridge",
  "sagemaker",
  "netflix n build",
  "cloud ignite",
];

/** Ensures only AWS-focused events are listed across the UI. */
export function filterAwsEventsOnly(items?: ScheduleItem[] | null): ScheduleItem[] {
  if (!Array.isArray(items) || items.length === 0) return DEFAULT_SCHEDULE;
  const filtered = items.filter((item) => {
    const haystack = `${item.title || ""} ${item.desc || ""} ${item.track || ""} ${item.awsService || ""}`.toLowerCase();
    return AWS_EVENT_KEYWORDS.some((kw) => haystack.includes(kw));
  });
  return filtered.length > 0 ? filtered : DEFAULT_SCHEDULE;
}

function isLegacyNonAwsRecord(eventName?: string | null): boolean {
  if (!eventName) return false;
  return /freshers\s*party/i.test(eventName);
}

export function formatEventDate(dateString?: string | null) {
  if (dateString) {
    try {
      const parts = dateString.split("-");
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const date = new Date(year, month, day, 12, 0, 0);

        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const monthsFull = [
          "January", "February", "March", "April", "May", "June",
          "July", "August", "September", "October", "November", "December",
        ];
        const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

        const dayNum = date.getDate();
        const monthStr = months[date.getMonth()];
        const monthFullStr = monthsFull[date.getMonth()];
        const yearNum = date.getFullYear();
        const weekdayStr = weekdays[date.getDay()];

        return {
          short: `${dayNum} ${monthStr.toUpperCase()} ${yearNum}`,
          full: `${weekdayStr}, ${dayNum} ${monthFullStr} ${yearNum}`,
          weekday: weekdayStr,
          dayMonth: `${dayNum} ${monthStr}`,
          dateFull: `${dayNum} ${monthFullStr} ${yearNum}`,
          passFormat: `${dayNum} ${monthStr} ${yearNum}`,
        };
      }
    } catch {
      // fallback
    }
  }

  return {
    short: "20 DEC 2026",
    full: "Sunday, 20 December 2026",
    weekday: "Sunday",
    dayMonth: "20 Dec",
    dateFull: "20 December 2026",
    passFormat: "20 Dec 2026",
  };
}

export function computeCountdownTarget(dateString: string, timeString: string): string {
  try {
    let hours = 9;
    let minutes = 0;

    const timeUpper = timeString.toUpperCase();
    const match12 = timeUpper.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/);
    if (match12) {
      let h = parseInt(match12[1], 10);
      const m = match12[2] ? parseInt(match12[2], 10) : 0;
      const meridiem = match12[3];
      if (meridiem === "PM" && h < 12) h += 12;
      if (meridiem === "AM" && h === 12) h = 0;
      hours = h;
      minutes = m;
    } else {
      const match24 = timeUpper.match(/(\d{1,2}):(\d{2})/);
      if (match24) {
        hours = parseInt(match24[1], 10);
        minutes = parseInt(match24[2], 10);
      }
    }

    const hh = String(hours).padStart(2, "0");
    const mm = String(minutes).padStart(2, "0");
    return `${dateString}T${hh}:${mm}:00+05:30`;
  } catch {
    return `${dateString}T09:00:00+05:30`;
  }
}

export function computePassTier(pt: any, eventOffers?: TimedOfferItem[] | null): EventPassTier {
  const regularPrice = Math.max(0, Number(pt.price ?? 0));
  const ebPrice = pt.early_bird_price !== null && pt.early_bird_price !== undefined ? Math.max(0, Number(pt.early_bird_price)) : null;
  const ebSlots = Number(pt.early_bird_slots || 0);
  const ebClaimed = Number(pt.early_bird_claimed || 0);
  const ebStartsAt = pt.early_bird_starts_at || null;
  const ebDeadline = pt.early_bird_deadline || null;

  const salesStartAt = pt.sales_start_at || null;
  const salesEndAt = pt.sales_end_at || null;

  const now = new Date();
  const tierStart = salesStartAt ? new Date(salesStartAt) : null;
  const tierEnd = salesEndAt ? new Date(salesEndAt) : null;

  const ebStartDate = ebStartsAt ? new Date(ebStartsAt) : null;
  const afterEbStart = !ebStartDate || isNaN(ebStartDate.getTime()) || now >= ebStartDate;
  const deadlineDate = ebDeadline ? new Date(ebDeadline) : null;
  const beforeDeadline = !deadlineDate || isNaN(deadlineDate.getTime()) || now <= deadlineDate;
  const hasEbSlots = ebSlots <= 0 || ebClaimed < ebSlots;
  const isEbActive = ebPrice !== null && ebPrice < regularPrice && afterEbStart && beforeDeadline && hasEbSlots;

  // Evaluate time-based event offers matching current timestamp
  let bestPrice = isEbActive && ebPrice !== null ? ebPrice : regularPrice;
  let activeOffer: EventPassTier["activeOffer"] = null;

  if (Array.isArray(eventOffers) && eventOffers.length > 0 && regularPrice > 0) {
    for (const offer of eventOffers) {
      if (!offer || offer.isActive === false) continue;
      if (offer.passTypeId && offer.passTypeId !== pt.id) continue;
      const oStart = offer.startsAt ? new Date(offer.startsAt) : null;
      const oEnd = offer.endsAt ? new Date(offer.endsAt) : null;
      if (oStart && !isNaN(oStart.getTime()) && now < oStart) continue;
      if (oEnd && !isNaN(oEnd.getTime()) && now > oEnd) continue;

      const val = Math.max(0, Number(offer.discountValue || 0));
      let offerPrice = regularPrice;
      if (offer.discountType === "FIXED_PRICE") {
        offerPrice = val;
      } else if (offer.discountType === "PERCENT") {
        offerPrice = Math.max(0, Math.round(regularPrice * (1 - Math.min(100, val) / 100)));
      } else if (offer.discountType === "FLAT") {
        offerPrice = Math.max(0, regularPrice - val);
      }

      if (offerPrice < bestPrice) {
        bestPrice = offerPrice;
        activeOffer = {
          id: offer.id,
          title: offer.title || "Special Offer",
          badge: offer.badge || offer.title || "Timed Offer",
          regularPrice,
          offerPrice,
          savings: Math.max(0, regularPrice - offerPrice),
          endsAt: offer.endsAt || null,
        };
      }
    }
  }

  const cap = Number(pt.capacity || 0);
  const sold = Number(pt.sold_count || 0);
  const isTierActive = pt.is_active !== false;

  let salesStatus: EventPassTier["salesStatus"] = "OPEN";
  if (!isTierActive) salesStatus = "INACTIVE";
  else if (sold >= cap) salesStatus = "SOLD_OUT";
  else if (tierStart && !isNaN(tierStart.getTime()) && now < tierStart) salesStatus = "UPCOMING";
  else if (tierEnd && !isNaN(tierEnd.getTime()) && now > tierEnd) salesStatus = "ENDED";

  return {
    id: pt.id,
    eventId: pt.event_id,
    name: pt.name || "AWS Event Pass",
    description: pt.description || "",
    price: regularPrice,
    effectivePrice: bestPrice,
    capacity: cap,
    soldCount: sold,
    remaining: Math.max(0, cap - sold),
    isActive: isTierActive,
    requiresApproval: Boolean(pt.requires_approval),
    salesStartAt,
    salesEndAt,
    salesStatus,
    ...(ebPrice !== null && {
      earlyBird: {
        enabled: ebPrice < regularPrice,
        price: ebPrice,
        regularPrice,
        discountAmount: Math.max(0, regularPrice - ebPrice),
        slots: ebSlots,
        claimed: ebClaimed,
        remainingSlots: Math.max(0, ebSlots - ebClaimed),
        startsAt: ebStartsAt,
        deadline: ebDeadline,
        isActive: isEbActive,
      },
    }),
    activeOffer,
  };
}

function mapDbEventToItem(
  ev: any,
  rawPassTypes: any[],
  options?: { includeInactivePassTypes?: boolean }
): AwsEventItem {
  const eventOffers: TimedOfferItem[] = Array.isArray(ev.offers_json) ? ev.offers_json : [];
  const tiers = rawPassTypes
    .filter(
      (pt) =>
        pt.event_id === ev.id &&
        (options?.includeInactivePassTypes ? true : pt.is_active !== false)
    )
    .map((pt) => computePassTier(pt, eventOffers));

  const activeTiers = tiers.filter((t) => t.isActive);
  const pricePool = activeTiers.length > 0 ? activeTiers : tiers;

  const totalCap = Number(ev.total_capacity || 250);
  const soldCount = tiers.reduce((acc, t) => acc + t.soldCount, 0);
  const lowestPrice = pricePool.length > 0 ? Math.min(...pricePool.map((t) => t.effectivePrice)) : 0;

  return {
    id: ev.id,
    slug: ev.slug,
    title: ev.title,
    eventSubheading: ev.ticket_design_json?.eventSubheading || "",
    subtitle: ev.subtitle || "",
    ticketDesign: ev.ticket_design_json || null,
    category: ev.category || "AWS Event",
    description: ev.description || "",
    tagline: ev.tagline || DESIGN_TOKENS.event.tagline,
    eyebrow: ev.eyebrow || DESIGN_TOKENS.event.eyebrow,
    eventDate: ev.event_date || "2026-12-20",
    eventTime: ev.event_time || "9:00 AM Onwards",
    venueName: ev.venue_name || "LJIET Auditorium",
    venueLocation: (ev.venue_location || "").trim(),
    venueMapUrl: ev.venue_map_url || "https://maps.google.com",
    bannerImageUrl: ev.banner_image_url || "/assets/aws-banner.svg",
    salesStartAt: ev.sales_start_at || "2026-11-01T00:00:00+05:30",
    salesEndAt: ev.sales_end_at || "2026-12-31T23:59:59+05:30",
    isSalesActive: ev.is_sales_active !== false,
    status: ev.status || "PUBLISHED",
    isFeatured: Boolean(ev.is_featured),
    totalCapacity: totalCap,
    soldCount,
    availablePasses: Math.max(0, totalCap - soldCount),
    lowestPrice,
    passTypes: tiers,
    schedule: Array.isArray(ev.schedule_json) ? ev.schedule_json : DEFAULT_SCHEDULE,
    faqs: Array.isArray(ev.faqs_json) && ev.faqs_json.length > 0 ? ev.faqs_json : DEFAULT_FAQS,
    inclusions: Array.isArray(ev.inclusions_json) && ev.inclusions_json.length > 0 ? ev.inclusions_json : DEFAULT_INCLUSIONS,
    tracks: Array.isArray(ev.tracks_json) ? ev.tracks_json : [],
    hasFoodOption: Boolean(ev.has_food_option),
    foodOptions:
      Array.isArray(ev.food_options_json) && ev.food_options_json.length > 0
        ? ev.food_options_json.map(String)
        : ["Regular", "Jain"],
    collectGender: (() => {
      const cfg = parseBookingFormConfig(ev.custom_fields_json, ev.collect_gender);
      return ev.collect_gender !== false && cfg.standardFields.gender.enabled;
    })(),
    customFields: parseBookingFormConfig(ev.custom_fields_json, ev.collect_gender).customFields,
    formConfig: parseBookingFormConfig(ev.custom_fields_json, ev.collect_gender),
    offers: eventOffers,
    extraInfo: ev.extra_info || "",
    contactEmail: ev.contact_email || "aws.sbg.ljiet@gmail.com",
    contactPhone: ev.contact_phone || "",
    contactInstagram: ev.contact_instagram || "@aws_sbg_ljiet",
    convenienceFee: Number(ev.convenience_fee || 0),
    taxRatePercent: Number(ev.tax_rate_percent || 0),
    taxLabel: ev.tax_label || "GST",
    taxApplyOn: ev.tax_apply_on || "TICKET_AND_FEE",
    formattedDate: formatEventDate(ev.event_date),
    countdownTarget: computeCountdownTarget(ev.event_date || "2026-12-20", ev.event_time || "9:00 AM Onwards"),
  };
}

export const DEFAULT_SCHEDULE: ScheduleItem[] = CLOUDCRAFT_DEFAULT_SCHEDULE;

export const DEFAULT_FAQS: FaqItem[] = CLOUDCRAFT_DEFAULT_FAQS;

export const DEFAULT_INCLUSIONS: InclusionItem[] = CLOUDCRAFT_DEFAULT_INCLUSIONS;

export const DEFAULT_AWS_EVENTS: AwsEventItem[] = [
  {
    id: CLOUDCRAFT_EVENT_SEED.id,
    slug: CLOUDCRAFT_EVENT_SEED.slug,
    title: CLOUDCRAFT_EVENT_SEED.title,
    subtitle: CLOUDCRAFT_EVENT_SEED.subtitle,
    category: CLOUDCRAFT_EVENT_SEED.category,
    description: CLOUDCRAFT_EVENT_SEED.description,
    tagline: CLOUDCRAFT_EVENT_SEED.tagline,
    eyebrow: CLOUDCRAFT_EVENT_SEED.eyebrow,
    eventDate: CLOUDCRAFT_EVENT_SEED.eventDate,
    eventTime: CLOUDCRAFT_EVENT_SEED.eventTime,
    venueName: CLOUDCRAFT_EVENT_SEED.venueName,
    venueLocation: CLOUDCRAFT_EVENT_SEED.venueLocation,
    venueMapUrl: CLOUDCRAFT_EVENT_SEED.venueMapUrl,
    bannerImageUrl: CLOUDCRAFT_EVENT_SEED.bannerImageUrl,
    salesStartAt: CLOUDCRAFT_EVENT_SEED.salesStartAt,
    salesEndAt: CLOUDCRAFT_EVENT_SEED.salesEndAt,
    isSalesActive: true,
    status: "PUBLISHED",
    isFeatured: true,
    totalCapacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
    soldCount: 0,
    availablePasses: CLOUDCRAFT_EVENT_SEED.totalCapacity,
    lowestPrice: CLOUDCRAFT_EVENT_SEED.price,
    passTypes: [
      {
        id: "cloudcraft-workshop-pass",
        eventId: CLOUDCRAFT_EVENT_SEED.id,
        name: CLOUDCRAFT_EVENT_SEED.passName,
        description: CLOUDCRAFT_EVENT_SEED.passDescription,
        price: CLOUDCRAFT_EVENT_SEED.price,
        effectivePrice: CLOUDCRAFT_EVENT_SEED.price,
        capacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
        soldCount: 0,
        remaining: CLOUDCRAFT_EVENT_SEED.totalCapacity,
        isActive: true,
        salesStatus: "OPEN",
      },
    ],
    schedule: DEFAULT_SCHEDULE,
    faqs: DEFAULT_FAQS,
    inclusions: DEFAULT_INCLUSIONS,
    tracks: [],
    hasFoodOption: true,
    foodOptions: ["Regular", "Jain"],
    collectGender: true,
    customFields: [],
    formConfig: DEFAULT_BOOKING_FORM_CONFIG,
    offers: [],
    extraInfo: CLOUDCRAFT_EVENT_SEED.extraInfo,
    contactEmail: CLOUDCRAFT_EVENT_SEED.contactEmail,
    contactPhone: "",
    contactInstagram: CLOUDCRAFT_EVENT_SEED.contactInstagram,
    convenienceFee: 0,
    taxRatePercent: 0,
    taxLabel: "GST",
    taxApplyOn: "TICKET_AND_FEE",
    formattedDate: formatEventDate(CLOUDCRAFT_EVENT_SEED.eventDate),
    countdownTarget: computeCountdownTarget(
      CLOUDCRAFT_EVENT_SEED.eventDate,
      CLOUDCRAFT_EVENT_SEED.eventTime
    ),
  },
];

export const DEFAULT_EVENT_CONFIG: EventConfig = {
  eventName: DESIGN_TOKENS.event.name,
  edition: CLOUDCRAFT_EVENT_SEED.title,
  tagline: CLOUDCRAFT_EVENT_SEED.tagline,
  eyebrow: CLOUDCRAFT_EVENT_SEED.eyebrow,
  eventDate: CLOUDCRAFT_EVENT_SEED.eventDate,
  eventTime: CLOUDCRAFT_EVENT_SEED.eventTime,
  venueName: CLOUDCRAFT_EVENT_SEED.venueName,
  venueLocation: CLOUDCRAFT_EVENT_SEED.venueLocation,
  venueMapUrl: CLOUDCRAFT_EVENT_SEED.venueMapUrl,
  bannerImageUrl: CLOUDCRAFT_EVENT_SEED.bannerImageUrl,
  contactEmail: CLOUDCRAFT_EVENT_SEED.contactEmail,
  contactPhone: "",
  contactInstagram: CLOUDCRAFT_EVENT_SEED.contactInstagram,
  salesStartAt: CLOUDCRAFT_EVENT_SEED.salesStartAt,
  salesEndAt: CLOUDCRAFT_EVENT_SEED.salesEndAt,
  isSalesActive: true,
  totalCapacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
  price: CLOUDCRAFT_EVENT_SEED.price,
  passName: CLOUDCRAFT_EVENT_SEED.passName,
  passDescription: CLOUDCRAFT_EVENT_SEED.passDescription,
  soldCount: 0,
  availablePasses: CLOUDCRAFT_EVENT_SEED.totalCapacity,
  earlyBird: {
    enabled: false,
    earlyBirdPrice: CLOUDCRAFT_EVENT_SEED.price,
    regularPrice: CLOUDCRAFT_EVENT_SEED.price,
    discountAmount: 0,
    slots: 0,
    claimed: 0,
    remainingSlots: 0,
    deadline: CLOUDCRAFT_EVENT_SEED.salesEndAt,
    isActive: false,
    badgeText: "",
  },
  schedule: DEFAULT_SCHEDULE,
  faqs: DEFAULT_FAQS,
  inclusions: DEFAULT_INCLUSIONS,
  formattedDate: formatEventDate(CLOUDCRAFT_EVENT_SEED.eventDate),
  countdownTarget: computeCountdownTarget(
    CLOUDCRAFT_EVENT_SEED.eventDate,
    CLOUDCRAFT_EVENT_SEED.eventTime
  ),
};

async function queryEventsFromDb(includeAllStatuses: boolean): Promise<AwsEventItem[]> {
  if (!isSupabaseConfigured()) {
    return DEFAULT_AWS_EVENTS;
  }

  try {
    const supabase = createAdminClient();
    let query = supabase
      .from("events")
      .select("*, pass_types(*)")
      .order("is_featured", { ascending: false })
      .order("event_date", { ascending: true });

    if (!includeAllStatuses) {
      query = query.eq("status", "PUBLISHED");
    }

    const { data: eventsRows, error } = await query;
    if (error) {
      console.error("Error querying events table:", error.message);
      return [];
    }
    if (!eventsRows || eventsRows.length === 0) {
      return [];
    }

    return eventsRows.map((ev: any) => {
      const nestedPasses = Array.isArray(ev.pass_types)
        ? [...ev.pass_types].sort((a: any, b: any) => Number(a?.price || 0) - Number(b?.price || 0))
        : [];
      return mapDbEventToItem(ev, nestedPasses, {
        includeInactivePassTypes: includeAllStatuses,
      });
    });
  } catch (err) {
    console.error("Error loading multi-event catalog:", err);
    return [];
  }
}

const getCachedPublishedEvents = unstable_cache(
  async () => queryEventsFromDb(false),
  ["published-events-catalog-v1"],
  { tags: [EVENTS_CACHE_TAG], revalidate: 120 }
);

const getCachedGlobalEventSettings = unstable_cache(
  async () => {
    if (!isSupabaseConfigured()) return null;
    try {
      const supabase = createAdminClient();
      const { data } = await supabase.from("event_settings").select("*").limit(1).maybeSingle();
      return data || null;
    } catch {
      return null;
    }
  },
  ["global-event-settings-v1"],
  { tags: [EVENTS_CACHE_TAG], revalidate: 120 }
);

/** Fetch all AWS events (single-organizer multi-event catalog). */
export async function getEventsList(options?: {
  includeAllStatuses?: boolean;
}): Promise<AwsEventItem[]> {
  if (options?.includeAllStatuses) {
    return queryEventsFromDb(true);
  }
  return getCachedPublishedEvents();
}

/** Fetch a single AWS event by slug or UUID (with fallback to featured/first event). */
export async function getEventBySlugOrId(slugOrId?: string | null): Promise<AwsEventItem | null> {
  const list = await getEventsList();
  if (!slugOrId) {
    return list.find((e) => e.isFeatured) || list[0] || null;
  }

  const fromList = list.find((e) => e.slug === slugOrId || e.id === slugOrId);
  if (fromList) {
    return fromList;
  }

  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const supabase = createAdminClient();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);
    let query = supabase.from("events").select("*, pass_types(*)");
    if (isUuid) {
      query = query.or(`id.eq.${slugOrId},slug.eq.${slugOrId}`);
    } else {
      query = query.eq("slug", slugOrId);
    }

    const { data: ev, error } = await query.maybeSingle();
    if (error || !ev) {
      return null;
    }

    const nestedPasses = Array.isArray(ev.pass_types)
      ? [...ev.pass_types].sort((a: any, b: any) => Number(a?.price || 0) - Number(b?.price || 0))
      : [];
    return mapDbEventToItem(ev, nestedPasses);
  } catch {
    return null;
  }
}

export async function getEventConfig(): Promise<EventConfig> {
  if (!isSupabaseConfigured()) {
    return DEFAULT_EVENT_CONFIG;
  }

  try {
    // Both queries use tagged Data Cache (`events-catalog`) and revalidate immediately on admin mutations
    const [globalSettings, eventsList] = await Promise.all([
      getCachedGlobalEventSettings(),
      getCachedPublishedEvents(),
    ]);

    const mapped = eventsList.find((e) => e.isFeatured) || eventsList[0];
    if (mapped) {
      const primaryTier = mapped.passTypes[0];
      const eb = primaryTier?.earlyBird;
      const regularPrice = eb?.regularPrice ?? primaryTier?.price ?? DEFAULT_EVENT_CONFIG.price;
      const ebPrice = eb?.price ?? primaryTier?.effectivePrice ?? regularPrice;
      const discountAmount = Math.max(0, regularPrice - ebPrice);

      return {
        eventName: globalSettings?.event_name || DESIGN_TOKENS.event.name,
        edition: mapped.title || DESIGN_TOKENS.event.edition,
        tagline: globalSettings?.tagline || mapped.tagline || DESIGN_TOKENS.event.tagline,
        eyebrow: globalSettings?.eyebrow || mapped.eyebrow || DESIGN_TOKENS.event.eyebrow,
        eventDate: mapped.eventDate,
        eventTime: mapped.eventTime,
        venueName: mapped.venueName,
        venueLocation: mapped.venueLocation,
        venueMapUrl: mapped.venueMapUrl,
        bannerImageUrl:
          globalSettings?.banner_image_url || mapped.bannerImageUrl || DEFAULT_EVENT_CONFIG.bannerImageUrl,
        contactEmail: globalSettings?.contact_email || mapped.contactEmail || DEFAULT_EVENT_CONFIG.contactEmail,
        contactPhone: globalSettings?.contact_phone || mapped.contactPhone || DEFAULT_EVENT_CONFIG.contactPhone,
        contactInstagram:
          globalSettings?.contact_instagram ||
          mapped.contactInstagram ||
          DEFAULT_EVENT_CONFIG.contactInstagram,
        salesStartAt: mapped.salesStartAt,
        salesEndAt: mapped.salesEndAt,
        isSalesActive: mapped.isSalesActive,
        totalCapacity: mapped.totalCapacity,
        price: primaryTier?.effectivePrice ?? 0,
        passName: primaryTier?.name || DEFAULT_EVENT_CONFIG.passName,
        passDescription: primaryTier?.description || DEFAULT_EVENT_CONFIG.passDescription,
        soldCount: mapped.soldCount,
        availablePasses: mapped.availablePasses,
        earlyBird: {
          enabled: Boolean(eb?.enabled),
          earlyBirdPrice: ebPrice,
          regularPrice,
          discountAmount,
          slots: eb?.slots || 0,
          claimed: eb?.claimed || 0,
          remainingSlots: eb?.remainingSlots || 0,
          deadline: eb?.deadline || "",
          isActive: Boolean(eb?.isActive),
          badgeText: eb?.isActive ? `⚡ EARLY BIRD · SAVE ₹${discountAmount}` : "",
        },
        schedule: mapped.schedule,
        faqs: mapped.faqs,
        inclusions: mapped.inclusions,
        formattedDate: mapped.formattedDate,
        countdownTarget: mapped.countdownTarget,
      };
    }

    const supabase = createAdminClient();
    const [eventRes, passRes, ebRes] = await Promise.all([
      supabase.from("event_settings").select("*").limit(1).maybeSingle(),
      supabase.from("pass_types").select("*").eq("is_active", true).limit(1).maybeSingle(),
      supabase.from("event_content").select("*").eq("section_key", "early_bird_offer").limit(1).maybeSingle(),
    ]);

    const event = eventRes.data;
    const pass = passRes.data;
    const ebContent = ebRes.data?.content_json || {};

    if (!event || isLegacyNonAwsRecord(event.event_name)) {
      return DEFAULT_EVENT_CONFIG;
    }

    const eventDate = event.event_date || DEFAULT_EVENT_CONFIG.eventDate;
    const eventTime = event.event_time || DEFAULT_EVENT_CONFIG.eventTime;
    const totalCap = event.total_capacity || pass?.capacity || DEFAULT_EVENT_CONFIG.totalCapacity;
    const sold = pass?.sold_count || 0;
    const avail = Math.max(0, totalCap - sold);

    const ebEnabled = ebContent.enabled !== undefined ? Boolean(ebContent.enabled) : DEFAULT_EVENT_CONFIG.earlyBird.enabled;
    const ebPrice = ebContent.early_bird_price !== undefined ? Number(ebContent.early_bird_price) : DEFAULT_EVENT_CONFIG.earlyBird.earlyBirdPrice;
    const regPrice = ebContent.regular_price !== undefined ? Number(ebContent.regular_price) : (pass?.price || DEFAULT_EVENT_CONFIG.earlyBird.regularPrice);
    const ebSlots = ebContent.slots !== undefined ? Number(ebContent.slots) : DEFAULT_EVENT_CONFIG.earlyBird.slots;
    const ebClaimed = ebContent.claimed !== undefined ? Number(ebContent.claimed) : 0;
    const ebDeadline = ebContent.deadline || DEFAULT_EVENT_CONFIG.earlyBird.deadline;

    const now = new Date();
    const deadlineDate = new Date(ebDeadline);
    const isBeforeDeadline = isNaN(deadlineDate.getTime()) || now < deadlineDate;
    const hasRemainingSlots = ebSlots <= 0 || ebClaimed < ebSlots;
    const isEbActive = ebEnabled && isBeforeDeadline && hasRemainingSlots;

    const discountAmount = Math.max(0, regPrice - ebPrice);
    const remainingSlots = Math.max(0, ebSlots - ebClaimed);

    const earlyBird: EarlyBirdConfig = {
      enabled: ebEnabled,
      earlyBirdPrice: ebPrice,
      regularPrice: regPrice,
      discountAmount,
      slots: ebSlots,
      claimed: ebClaimed,
      remainingSlots,
      deadline: ebDeadline,
      isActive: isEbActive,
      badgeText: isEbActive ? `⚡ EARLY BIRD · SAVE ₹${discountAmount}` : "",
    };

    const effectivePrice = isEbActive ? ebPrice : (pass?.price || regPrice);
    const effectivePassName = pass?.name || (isEbActive ? "AWS Early Bird Pass" : DEFAULT_EVENT_CONFIG.passName);

    return {
      eventName: event.event_name || DEFAULT_EVENT_CONFIG.eventName,
      edition: event.edition || DEFAULT_EVENT_CONFIG.edition,
      tagline: event.tagline || DEFAULT_EVENT_CONFIG.tagline,
      eyebrow: event.eyebrow || DEFAULT_EVENT_CONFIG.eyebrow,
      eventDate,
      eventTime,
      venueName: event.venue_name || DEFAULT_EVENT_CONFIG.venueName,
      venueLocation: event.venue_location || DEFAULT_EVENT_CONFIG.venueLocation,
      venueMapUrl: event.venue_map_url || DEFAULT_EVENT_CONFIG.venueMapUrl,
      bannerImageUrl: event.banner_image_url || DEFAULT_EVENT_CONFIG.bannerImageUrl,
      contactEmail: event.contact_email || DEFAULT_EVENT_CONFIG.contactEmail,
      contactPhone: event.contact_phone || DEFAULT_EVENT_CONFIG.contactPhone,
      contactInstagram: event.contact_instagram || DEFAULT_EVENT_CONFIG.contactInstagram,
      salesStartAt: event.sales_start_at || DEFAULT_EVENT_CONFIG.salesStartAt,
      salesEndAt: event.sales_end_at || DEFAULT_EVENT_CONFIG.salesEndAt,
      isSalesActive: event.is_sales_active !== undefined ? Boolean(event.is_sales_active) : true,
      totalCapacity: totalCap,
      price: effectivePrice,
      passName: effectivePassName,
      passDescription: isEbActive
        ? DEFAULT_EVENT_CONFIG.passDescription
        : (pass?.description || DEFAULT_EVENT_CONFIG.passDescription),
      soldCount: sold,
      availablePasses: avail,
      earlyBird,
      schedule: filterAwsEventsOnly(event.schedule_json),
      faqs: Array.isArray(event.faqs_json) && event.faqs_json.length > 0
        ? event.faqs_json
        : DEFAULT_FAQS,
      inclusions: Array.isArray(event.inclusions_json) && event.inclusions_json.length > 0
        ? event.inclusions_json
        : DEFAULT_INCLUSIONS,
      formattedDate: formatEventDate(eventDate),
      countdownTarget: computeCountdownTarget(eventDate, eventTime),
    };
  } catch (err) {
    console.error("Error fetching AWS event configuration:", err);
    return DEFAULT_EVENT_CONFIG;
  }
}
