import React from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { ChevronLeft, MoreVertical, Mail } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { DigitalPass } from "@/components/pass/DigitalPass";
import { createAdminClient } from "@/utils/supabase/admin";
import { formatEventDate } from "@/lib/event-config";
import { ADMIN_COOKIE_NAME, getAdminSession } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface PassPageProps {
  params: Promise<{ passId: string }>;
  searchParams: Promise<{ token?: string }>;
}

export default async function PassPage({ params, searchParams }: PassPageProps) {
  const { passId } = await params;
  const { token } = await searchParams;
  const providedToken = token?.trim() || "";
  const supabase = createAdminClient();

  // Query pass by UUID, 64-char qr_token, or pass_code
  let query = supabase.from("passes").select("*, bookings(*, payments(*))");
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(passId);
  const isQrToken = /^[0-9a-f]{64}$/i.test(passId);
  if (isUuid) {
    query = query.eq("id", passId);
  } else if (isQrToken) {
    query = query.eq("qr_token", passId);
  } else {
    query = query.eq("pass_code", passId);
  }

  const { data: pass } = await query.maybeSingle();

  let isAuthorized = true;
  if (pass && !isUuid && !isQrToken) {
    const cookieStore = await cookies();
    const adminSession = await getAdminSession(cookieStore.get(ADMIN_COOKIE_NAME)?.value);
    const isAdmin = Boolean(adminSession && adminSession.role !== "scanner");
    const tokenMatches = Boolean(providedToken && pass.qr_token === providedToken);
    isAuthorized = isAdmin || tokenMatches;
  }

  if (!pass || !isAuthorized) {
    return (
      <div className="cosmic-bg min-h-screen flex flex-col justify-between">
        <Navbar />
        <main className="flex-1 max-w-md mx-auto px-4 py-16 text-center">
          <h1 className="text-xl font-bold text-content-primary mb-2">
            Pass Not Found
          </h1>
          <p className="text-xs text-content-secondary mb-6">
            The pass you are looking for does not exist or has expired.
          </p>
          <Link
            href="/booking"
            className="text-xs font-semibold text-accent-primary hover:underline"
          >
            Book a new pass &rarr;
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const { data: eventRow } = pass.event_id
    ? await supabase.from("events").select("*").eq("id", pass.event_id).maybeSingle()
    : { data: null };

  const { data: eventSettings } = !eventRow
    ? await supabase.from("event_settings").select("*").limit(1).maybeSingle()
    : { data: null };

  const evInfo = eventRow || eventSettings;
  const eventDateStr = formatEventDate(evInfo?.event_date).passFormat;

  const booking = (pass as any).bookings;
  const payment = Array.isArray(booking?.payments) ? booking.payments[0] : booking?.payments;
  const resolvedFoodOption =
    booking?.food_option ||
    payment?.raw_payload?.food_option ||
    payment?.raw_payload?.foodOption ||
    (eventRow?.has_food_option ? "Regular" : "Not Included");

  const paymentDate = payment?.created_at
    ? new Date(payment.created_at).toISOString().split("T")[0]
    : booking?.created_at
      ? new Date(booking.created_at).toISOString().split("T")[0]
      : undefined;

  const txnId =
    payment?.provider_payment_id ||
    payment?.provider_order_id ||
    `AWS-${pass.pass_code}`;

  const passProps = {
    id: pass.id,
    passCode: pass.pass_code,
    qrToken: pass.qr_token,
    attendeeName: pass.attendee_name,
    enrollmentId: pass.enrollment_id,
    passTypeName: pass.pass_type_name,
    eventTitle: pass.event_title || eventRow?.title || "AWS Student Builder Group",
    eventCategory: eventRow?.category || "AWS Event",
    eventDate: eventDateStr,
    eventTime: evInfo?.event_time || "9:00 AM Onwards",
    venueName: evInfo?.venue_name || "LJIET Auditorium",
    venueLocation: evInfo?.venue_location || "Ahmedabad",
    department: booking?.department || "Cloud & DevOps",
    mobileNumber: booking?.mobile_number || "98765 43210",
    foodOption: resolvedFoodOption,
    selectedTrack: booking?.selected_track || "",
    entryStatus: pass.entry_status,
    baseAmount: Number(booking?.base_amount ?? booking?.amount ?? 0),
    discountAmount: Number(booking?.discount_amount ?? 0),
    couponCode: booking?.coupon_code || null,
    convenienceFee: Number(booking?.convenience_fee ?? 0),
    taxAmount: Number(booking?.tax_amount ?? 0),
    taxBreakdown: Array.isArray(booking?.tax_breakdown_json) ? booking.tax_breakdown_json : [],
    paidAmount: Number(booking?.amount ?? 0),
    paymentStatus: booking?.status === "CONFIRMED" ? "Completed" : booking?.status || "Completed",
    paymentDate,
    txnId,
  };

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 py-6 sm:py-10 w-full">
        {/* Top Bar (Screen 7) */}
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/"
            className="p-2 -ml-2 rounded-full text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors flex items-center gap-1 text-xs font-semibold"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Home</span>
          </Link>

          <h1 className="text-base font-bold font-display text-content-primary tracking-wide">
            My Pass
          </h1>

          <div className="p-2 -mr-2 text-content-muted">
            <MoreVertical className="w-4 h-4" />
          </div>
        </div>

        {/* Email & Spam Folder Notice */}
        <div className="w-full bg-gradient-to-r from-bg-surface via-bg-surface to-accent-primary/10 border border-accent-primary/30 rounded-2xl p-4 mb-6 text-left shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-accent-primary/20 text-accent-secondary shrink-0 mt-0.5">
              <Mail className="w-4 h-4" />
            </div>
            <div className="text-xs space-y-1">
              <p className="font-bold text-content-primary">
                Pass also sent to your registered Email ID! 🎟️
              </p>
              <p className="text-content-secondary text-[11px] leading-relaxed">
                If you are not able to find it in your primary inbox, please check your <strong>Spam, Junk, or Promotions</strong> folder.
              </p>
            </div>
          </div>
        </div>

        {/* Digital Pass Card */}
        <DigitalPass pass={passProps} showActions={true} />
      </main>

      <Footer />
    </div>
  );
}
