"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Calendar,
  MapPin,
  CreditCard,
  Ticket,
} from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";
import { formatInr } from "@/lib/pricing";
import { Skeleton } from "@/components/ui/Skeleton";

function ApprovedBookingCheckoutContent() {
  const params = useParams<{ bookingId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const bookingId = params.bookingId;
  const token = searchParams.get("token");

  const [booking, setBooking] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = token ? `?token=${encodeURIComponent(token)}` : "";
    fetch(`/api/checkout/booking/${encodeURIComponent(bookingId)}${q}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!data.success) {
          setError(data.error || "Unable to load checkout details.");
        } else {
          setBooking(data.booking);
        }
      })
      .catch(() => setError("Network error while loading your registration."))
      .finally(() => setLoading(false));
  }, [bookingId, token]);

  const handleProceedToPay = async () => {
    try {
      setPaying(true);
      setError(null);
      const res = await fetch(`/api/checkout/booking/${encodeURIComponent(bookingId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to initialize payment.");

      if (data.alreadyConfirmed && data.passId) {
        router.push(`/pass/${encodeURIComponent(data.passId)}`);
        return;
      }
      if (data.isFree && data.passId) {
        router.push(`/payment-success?passId=${encodeURIComponent(data.passId)}`);
        return;
      }

      sessionStorage.setItem("aws_sbg_order_data", JSON.stringify(data));
      router.push(`/payment?orderId=${encodeURIComponent(data.orderId)}`);
    } catch (err: any) {
      setError(err.message);
      setPaying(false);
    }
  };

  return (
    <main className="flex-1 max-w-lg mx-auto px-4 py-10 w-full">
      {loading ? (
        <div className="bg-white border border-border-subtle rounded-card-lg p-6 sm:p-7 shadow-card space-y-4">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      ) : error && !booking ? (
        <div className="bg-white border border-semantic-danger/30 rounded-card p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-semantic-danger mx-auto" />
          <h1 className="text-lg font-black text-content-primary">Payment Link Unavailable</h1>
          <p className="text-xs text-content-secondary">{error}</p>
          <Button href="/portal" size="sm" pill={false}>
            Go to Attendee Portal
          </Button>
        </div>
      ) : booking ? (
        <div className="bg-white border border-border-default rounded-card-lg p-6 sm:p-7 shadow-card space-y-5">
          {booking.status === "CONFIRMED" && booking.passId ? (
            <div className="text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h1 className="text-xl font-black text-content-primary">Payment Already Completed</h1>
              <p className="text-xs text-content-secondary">
                Your ticket is active! Pass Code: <strong className="font-mono">{booking.passCode}</strong>
              </p>
              <Button href={`/pass/${booking.passId}`} size="md" pill={false} icon={<Ticket className="w-4 h-4" />}>
                View My Ticket
              </Button>
            </div>
          ) : booking.status === "PENDING_APPROVAL" ? (
            <div className="text-center space-y-4">
              <Clock className="w-12 h-12 text-amber-500 mx-auto" />
              <h1 className="text-xl font-black text-content-primary">Awaiting Organizer Approval</h1>
              <p className="text-xs text-content-secondary leading-relaxed">
                Your registration for <strong>{booking.eventTitle}</strong> is currently under review. Once approved by the organizers, you will receive an email with the active payment button.
              </p>
              <Link href="/portal" className="text-xs font-bold text-accent-secondary hover:underline block">
                Check status in My Portal &rarr;
              </Link>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase mb-2">
                    <CheckCircle2 className="w-3 h-3" /> Approved for Payment
                  </span>
                  <h1 className="text-xl font-black font-display text-content-primary">
                    {booking.eventTitle}
                  </h1>
                  <p className="text-xs text-content-secondary mt-0.5">
                    {booking.passTypeName} · {booking.fullName} ({booking.enrollmentId})
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-card bg-bg-elevated/60 border border-border-subtle space-y-1.5 text-xs text-content-secondary">
                {booking.eventDate && (
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-accent-primary" />
                    <span>{booking.eventDate} · {booking.eventTime}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-accent-secondary" />
                  <span>{booking.venueName}, {booking.venueLocation}</span>
                </div>
              </div>

              {/* Payment Breakdown */}
              <div className="p-4 rounded-card border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Ticket Price ({booking.passTypeName})</span>
                  <span className="font-bold text-slate-900">INR {formatInr(booking.baseAmount)}</span>
                </div>
                {Number(booking.discountAmount) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Discount {booking.couponCode ? `(${booking.couponCode})` : ""}</span>
                    <span>- INR {formatInr(booking.discountAmount)}</span>
                  </div>
                )}
                {Number(booking.convenienceFee) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Convenience Fee</span>
                    <span className="font-bold text-slate-900">INR {formatInr(booking.convenienceFee)}</span>
                  </div>
                )}
                {Array.isArray(booking.taxBreakdown) &&
                  booking.taxBreakdown.map((t: any, i: number) => (
                    <div key={i} className="flex justify-between text-slate-500">
                      <span>{t.label}</span>
                      <span className="font-semibold text-slate-700">INR {formatInr(t.amount)}</span>
                    </div>
                  ))}
                <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-black text-slate-900">
                  <span>Total Payable</span>
                  <span>INR {formatInr(booking.totalAmount)}</span>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-input bg-semantic-danger-soft border border-semantic-danger/30 text-semantic-danger text-xs">
                  {error}
                </div>
              )}

              <Button
                onClick={handleProceedToPay}
                loading={paying}
                size="lg"
                pill={false}
                icon={<CreditCard className="w-4 h-4" />}
                className="w-full"
              >
                {Number(booking.totalAmount) === 0
                  ? "Claim Approved Free Ticket"
                  : `Pay ₹${formatInr(booking.totalAmount)} & Get Ticket`}
              </Button>
            </>
          )}
        </div>
      ) : null}
    </main>
  );
}

export default function ApprovedBookingCheckoutPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <Suspense fallback={<div className="p-12 text-center text-xs">Loading checkout...</div>}>
        <ApprovedBookingCheckoutContent />
      </Suspense>
      <Footer />
    </div>
  );
}
