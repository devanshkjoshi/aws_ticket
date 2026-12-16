import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPaymentProvider } from "@/lib/payments";
import { getEmailProvider } from "@/lib/email";
import { generateQrToken, generatePassCode } from "@/lib/qr/generate-qr";
import { generatePassPdf } from "@/lib/pdf/generate-pass-pdf";
import { formatEventDate } from "@/lib/event-config";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature") || "";

    const paymentProvider = getPaymentProvider();
    const webhookResult = await paymentProvider.parseWebhook(rawBody, signature);

    if (!webhookResult.isValid) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
    }

    if (webhookResult.eventType === "payment.captured" && webhookResult.orderId) {
      const supabase = createAdminClient();

      const { data: paymentRecord } = await supabase
        .from("payments")
        .select("*, bookings(*)")
        .eq("provider_order_id", webhookResult.orderId)
        .maybeSingle();

      if (paymentRecord && paymentRecord.status !== "SUCCESS") {
        const booking = paymentRecord.bookings as any;

        await supabase
          .from("payments")
          .update({
            status: "SUCCESS",
            provider_payment_id: webhookResult.paymentId || paymentRecord.provider_payment_id,
            raw_payload: webhookResult.rawEvent,
            updated_at: new Date().toISOString(),
          })
          .eq("id", paymentRecord.id);

        await supabase
          .from("bookings")
          .update({
            status: "CONFIRMED",
            updated_at: new Date().toISOString(),
          })
          .eq("id", booking.id);

        if (booking.coupon_code) {
          const { data: cp } = await supabase
            .from("discount_coupons")
            .select("id, used_count")
            .ilike("code", booking.coupon_code)
            .limit(1)
            .maybeSingle();
          if (cp?.id) {
            await supabase
              .from("discount_coupons")
              .update({ used_count: (cp.used_count || 0) + 1 })
              .eq("id", cp.id);
          }
        }

        const rawPayload = (paymentRecord as any).raw_payload || {};
        if (booking.pass_type_id) {
          const { data: pt } = await supabase
            .from("pass_types")
            .select("sold_count, early_bird_claimed")
            .eq("id", booking.pass_type_id)
            .maybeSingle();
          if (pt) {
            await supabase
              .from("pass_types")
              .update({
                sold_count: (pt.sold_count || 0) + 1,
                early_bird_claimed: rawPayload.isEarlyBird
                  ? (pt.early_bird_claimed || 0) + 1
                  : (pt.early_bird_claimed || 0),
                updated_at: new Date().toISOString(),
              })
              .eq("id", booking.pass_type_id);
          }
        }

        // Check if pass already exists
        const { data: existingPass } = await supabase
          .from("passes")
          .select("id")
          .eq("booking_id", booking.id)
          .maybeSingle();

        if (!existingPass) {
          const passCode = generatePassCode();
          const qrToken = generateQrToken();

          const { data: ptRow } = booking.pass_type_id
            ? await supabase.from("pass_types").select("name").eq("id", booking.pass_type_id).maybeSingle()
            : { data: null };
          const dynamicPassTypeName = ptRow?.name || rawPayload.passTypeName || "Builder Pass";

          let targetEvent: any = null;
          if (booking.event_id) {
            const { data: evRow } = await supabase
              .from("events")
              .select("*")
              .eq("id", booking.event_id)
              .maybeSingle();
            targetEvent = evRow;
          }

          const { data: newPass } = await supabase
            .from("passes")
            .insert({
              booking_id: booking.id,
              event_id: booking.event_id || targetEvent?.id || null,
              event_title: targetEvent?.title || rawPayload.eventTitle || "AWS Student Builder Group",
              pass_code: passCode,
              qr_token: qrToken,
              attendee_name: booking.full_name,
              enrollment_id: booking.enrollment_id,
              pass_type_name: dynamicPassTypeName,
              status: "ACTIVE",
              entry_status: "NOT_ENTERED",
            })
            .select("*")
            .single();

          if (newPass) {
            try {
              const eventInfo = targetEvent || (await supabase.from("event_settings").select("*").limit(1).maybeSingle()).data;
              const eventDateStr = formatEventDate(eventInfo?.event_date).passFormat;

              const pdfBuffer = await generatePassPdf({
                passCode: newPass.pass_code,
                registrationCode: booking.registration_code || newPass.enrollment_id,
                qrToken: newPass.qr_token,
                attendeeName: newPass.attendee_name,
                enrollmentId: newPass.enrollment_id,
                passTypeName: newPass.pass_type_name,
                eventTitle: targetEvent?.title || eventInfo?.event_name || "AWS Student Builder Group",
                eventSubtitle: targetEvent?.subtitle || "",
                eventCategory: targetEvent?.category || "AWS Event",
                eventDate: eventDateStr,
                eventTime: eventInfo?.event_time || "9:00 AM Onwards",
                venueName: eventInfo?.venue_name || "LJIET Auditorium",
                venueLocation: eventInfo?.venue_location ?? "",
                department: booking.department || "Cloud & DevOps",
                mobileNumber: booking.mobile_number || "",
                selectedTrack: booking.selected_track || "",
                foodOption:
                  booking.food_option ||
                  paymentRecord?.raw_payload?.foodOption ||
                  paymentRecord?.raw_payload?.food_option ||
                  "Not Included",
                baseAmount: Number(booking.base_amount ?? booking.amount ?? 0),
                discountAmount: Number(booking.discount_amount ?? 0),
                couponCode: booking.coupon_code || null,
                convenienceFee: Number(booking.convenience_fee ?? 0),
                taxAmount: Number(booking.tax_amount ?? 0),
                taxBreakdown: Array.isArray(booking.tax_breakdown_json) ? booking.tax_breakdown_json : [],
                paidAmount: Number(booking.amount ?? 0),
                paymentStatus: "Completed",
                txnId: webhookResult.paymentId || `AWS-${newPass.pass_code}`,
                ticketDesign: targetEvent?.ticket_design_json || null,
              });

              const baseAppUrl = (
                process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app"
              ).replace(/\/+$/, "");

              const emailProvider = getEmailProvider();
              await emailProvider.sendPassEmail({
                toEmail: booking.email,
                attendeeName: newPass.attendee_name,
                enrollmentId: newPass.enrollment_id,
                passCode: newPass.pass_code,
                passType: newPass.pass_type_name,
                eventTitle: targetEvent?.title || eventInfo?.event_name || "AWS Student Builder Group",
                eventDate: eventDateStr,
                eventTime: eventInfo?.event_time || "9:00 AM Onwards",
                venueName: `${eventInfo?.venue_name || "LJIET Auditorium"}, ${eventInfo?.venue_location || "Ahmedabad"}`,
                passUrl: `${baseAppUrl}/pass/${newPass.id}`,
                pdfBuffer,
                pdfFileName: `AWS-SBG-LJIET-${newPass.pass_code}.pdf`,
              });
            } catch (emailErr) {
              console.error("Webhook email error:", emailErr);
            }
          }
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
