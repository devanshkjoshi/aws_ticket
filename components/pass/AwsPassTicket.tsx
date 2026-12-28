"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { buildOpaqueQrPayload } from "@/lib/qr/payload";
import { Calendar, MapPin, Ticket, Check } from "lucide-react";
import { formatInr, type TaxLineItem } from "@/lib/pricing";

export interface AwsPassTicketProps {
  passCode: string;
  qrToken: string;
  attendeeName: string;
  enrollmentId: string;
  passTypeName?: string;
  eventTitle?: string;
  eventCategory?: string;
  department?: string;
  mobileNumber?: string;
  foodOption?: string;
  selectedTrack?: string;
  eventDate?: string;
  eventTime?: string;
  venueName?: string;
  venueLocation?: string;
  eventDateDay?: string;
  eventDateMonthYear?: string;
  eventCity?: string;
  // Payment Summary props (AllEvents-style card)
  baseAmount?: number;
  discountAmount?: number;
  couponCode?: string | null;
  convenienceFee?: number;
  taxAmount?: number;
  taxBreakdown?: TaxLineItem[];
  paidAmount?: number;
  paymentStatus?: string;
  paymentDate?: string;
  txnId?: string;
}

export const AwsPassTicket: React.FC<AwsPassTicketProps> = ({
  passCode,
  qrToken,
  attendeeName,
  enrollmentId,
  passTypeName = "Builder Pass",
  eventTitle = "AWS Student Builder Group — Cloud Ignite 2026",
  eventCategory = "AWS Community Event",
  department = "Cloud & DevOps",
  foodOption,
  selectedTrack,
  eventDate = "20 Dec 2026",
  eventTime = "9:00 AM Onwards",
  venueName = "LJIET Auditorium",
  venueLocation = "Ahmedabad",
  baseAmount = 0,
  discountAmount = 0,
  couponCode,
  convenienceFee = 0,
  taxAmount = 0,
  taxBreakdown = [],
  paidAmount,
  paymentStatus = "Completed",
  paymentDate,
  txnId,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    // Encode ONLY the opaque, non-URL validation token for in-system gate scanning
    const qrPayload = buildOpaqueQrPayload(qrToken, passCode);

    QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: "M",
      margin: 3,
      width: 420,
      color: {
        dark: "#000000",
        light: "#FFFFFF",
      },
    })
      .then(setQrDataUrl)
      .catch(console.error);
  }, [qrToken, passCode]);

  const resolvedPaid =
    paidAmount !== undefined
      ? Number(paidAmount)
      : Math.max(0, Number(baseAmount) - Number(discountAmount) + Number(convenienceFee) + Number(taxAmount));

  const tierSubMeta = [
    selectedTrack,
    foodOption && foodOption !== "Not Included" ? foodOption : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const displayDateTime = `${eventDate} · ${eventTime} (IST)`;
  const displayVenue =
    venueLocation && !venueName.includes(venueLocation)
      ? `${venueName}, ${venueLocation}`
      : venueName;

  const formattedPaymentDate = paymentDate || new Date().toISOString().split("T")[0];
  const displayTxnId = txnId || `AWS-${passCode}`;

  return (
    <div className="keep-light w-full max-w-[440px] mx-auto rounded-2xl bg-[#EEF2F6] p-3.5 sm:p-5 shadow-inner">
      {/* ================================================================= */}
      {/* CARD 1: MAIN TICKET CARD (Scalloped vertical AllEvents layout)    */}
      {/* ================================================================= */}
      <div className="relative bg-white rounded-2xl shadow-md overflow-hidden border border-slate-200/80">
        {/* Top Brand Header */}
        <div className="flex items-center justify-center gap-2 py-3.5 px-4 border-b border-slate-100 bg-white">
          <img
            src="/assets/aws-sbg-logo.png"
            alt="AWS SBG LJIET"
            className="w-7 h-7 rounded-full object-cover border border-slate-200"
          />
          <div className="text-left leading-tight">
            <span className="text-sm font-black tracking-tight text-[#161E2D] block">
              AWS SBG <span className="text-[#FF9900]">LJIET</span>
            </span>
          </div>
        </div>

        {/* Event Banner Strip */}
        <div className="px-4 pt-4">
          <div className="aws-hero-band rounded-xl p-4 text-white relative overflow-hidden border border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#FF9900] text-[#16191F] text-[10px] font-black uppercase tracking-wider">
                {eventCategory}
              </span>
              <span className="text-[10px] font-mono text-slate-300 uppercase">
                LJIET Chapter
              </span>
            </div>
            <p className="text-sm sm:text-base font-black font-display leading-snug text-white">
              {eventTitle}
            </p>
            <p className="text-[11px] text-slate-300 mt-1">
              Build on AWS · Hands-On Cloud &amp; Architecture
            </p>
          </div>
        </div>

        {/* Event Details Section */}
        <div className="px-5 pt-4 pb-5 space-y-3.5">
          <div>
            <span className="text-[10px] font-bold tracking-widest uppercase text-slate-400 block mb-1">
              YOU ARE ATTENDING
            </span>
            <h2 className="text-lg sm:text-xl font-black font-display text-slate-900 leading-tight">
              {eventTitle}
            </h2>
          </div>

          {/* Date & Time Row */}
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0972D3] shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-800 leading-snug pt-0.5">
              {displayDateTime}
            </p>
          </div>

          {/* Venue Row */}
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-500 shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-800 leading-snug pt-0.5">
              {displayVenue}
            </p>
          </div>

          {/* Section Title: Your Tickets */}
          <div className="pt-2 flex items-center gap-2 text-slate-900 font-extrabold text-sm">
            <Ticket className="w-4 h-4 text-[#0972D3]" />
            <span>Your Tickets</span>
          </div>

          {/* Inner QR + Attendee Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
            {/* Centered QR Code */}
            <div className="flex items-center justify-center py-2">
              <div className="relative p-2 bg-white rounded-xl border border-slate-100">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Pass ${passCode}`}
                    className="w-48 h-48 sm:w-52 sm:h-52 object-contain"
                  />
                ) : (
                  <div className="w-48 h-48 bg-slate-100 animate-pulse rounded-lg" />
                )}
              </div>
            </div>

            {/* Attendee & Booking ID Columns */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  ATTENDEE
                </span>
                <p className="text-sm font-extrabold text-slate-900 leading-tight mt-0.5 break-words">
                  {attendeeName}
                </p>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                  {enrollmentId} · {department}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  BOOKING ID
                </span>
                <p className="text-sm font-extrabold font-mono text-slate-900 mt-0.5">
                  #{passCode}
                </p>
              </div>
            </div>

            {/* Tier & Price Row */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[#0972D3] shrink-0" />
                <span className="font-semibold text-slate-700 truncate">
                  {passTypeName}
                  {tierSubMeta ? ` | ${tierSubMeta}` : ""}
                </span>
              </div>
              <span className="font-extrabold text-slate-900 shrink-0">
                {Number(baseAmount) === 0 ? "Free" : `₹${formatInr(baseAmount)}`}
              </span>
            </div>
          </div>
        </div>

        {/* Scalloped Tear Edge Visual */}
        <div
          className="h-3 w-full"
          style={{
            backgroundImage:
              "radial-gradient(circle at 8px 12px, #EEF2F6 6px, transparent 6.5px)",
            backgroundSize: "16px 12px",
            backgroundRepeat: "repeat-x",
          }}
        />
      </div>

      {/* ================================================================= */}
      {/* CARD 2: PAYMENT SUMMARY CARD                                      */}
      {/* ================================================================= */}
      <div className="mt-3.5 bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 space-y-3">
        <h3 className="text-base font-black font-display text-slate-900">
          Payment Summary
        </h3>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>Status:</span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px]">
            <Check className="w-3 h-3" />
            <span>{paymentStatus}</span>
          </span>
          <span className="text-slate-400">· {formattedPaymentDate}</span>
        </div>

        <div className="space-y-1.5 text-xs pt-1">
          <div className="flex items-center justify-between text-slate-600">
            <span>Ticket price</span>
            <span className="font-bold text-slate-900">INR {formatInr(baseAmount)}</span>
          </div>

          {Number(discountAmount) > 0 && (
            <div className="flex items-center justify-between text-emerald-700 font-semibold">
              <span>Discount {couponCode ? `(${couponCode})` : ""}</span>
              <span>- INR {formatInr(discountAmount)}</span>
            </div>
          )}

          {Number(convenienceFee) > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>Convenience fee</span>
              <span className="font-bold text-slate-900">INR {formatInr(convenienceFee)}</span>
            </div>
          )}

          {(taxBreakdown.length > 0 || Number(taxAmount) > 0) && (
            <div className="pt-2 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                TAXES COLLECTED BY AWS SBG LJIET
              </span>
              {taxBreakdown.length > 0 ? (
                taxBreakdown.map((t, idx) => (
                  <div key={idx} className="flex items-center justify-between text-slate-500 pl-2">
                    <span>{t.label}</span>
                    <span className="font-semibold text-slate-700">INR {formatInr(t.amount)}</span>
                  </div>
                ))
              ) : (
                <div className="flex items-center justify-between text-slate-500 pl-2">
                  <span>Taxes</span>
                  <span className="font-semibold text-slate-700">INR {formatInr(taxAmount)}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
          <span className="text-sm font-extrabold text-slate-900">Paid Amount</span>
          <span className="text-base font-black text-slate-900">
            INR {formatInr(resolvedPaid)}
          </span>
        </div>

        <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-500">
          <span className="uppercase font-bold text-slate-400">TXN ID:</span>
          <span className="font-mono bg-slate-100 px-2.5 py-0.5 rounded text-slate-700 truncate">
            {displayTxnId}
          </span>
        </div>
      </div>
    </div>
  );
};
