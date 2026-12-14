"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ticket,
  User,
  Calendar,
  MapPin,
  Download,
  ExternalLink,
  LogOut,
  Save,
  Loader2,
  CheckCircle2,
  QrCode,
  ArrowRight,
  LogIn,
  UserPlus,
  CreditCard,
  Clock,
  ChevronDown,
  ChevronUp,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Skeleton, SkeletonCircle } from "@/components/ui/Skeleton";
import { Button } from "@/components/common/Button";
import { BranchSelect } from "@/components/booking/BranchSelect";
import { DigitalPass } from "@/components/pass/DigitalPass";
import { GENDER_OPTIONS } from "@/lib/validators";
import type { AwsEventItem } from "@/lib/event-config";

export default function AttendeePortalPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [bookings, setBookings] = useState<any[]>([]);
  const [eventsList, setEventsList] = useState<AwsEventItem[]>([]);
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null);

  const [profile, setProfile] = useState({
    fullName: "",
    enrollmentId: "",
    department: "",
    mobileNumber: "",
    defaultGender: "Male",
    defaultFoodOption: "Regular",
  });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const loadPortal = async () => {
    try {
      setLoading(true);
      const [accRes, evRes] = await Promise.all([
        fetch("/api/account/profile", { cache: "no-store" }),
        fetch("/api/events", { cache: "no-store" }),
      ]);

      const accData = await accRes.json();
      if (accData.authenticated) {
        setAuthenticated(true);
        setUserEmail(accData.user?.email || "");
        setBookings(accData.bookings || []);
        if (accData.profile) {
          setProfile({
            fullName: accData.profile.full_name || "",
            enrollmentId: accData.profile.enrollment_id || "",
            department: accData.profile.department || "",
            mobileNumber: accData.profile.mobile_number || "",
            defaultGender: accData.profile.default_gender || "Male",
            defaultFoodOption: accData.profile.default_food_option || "Regular",
          });
        }
      } else {
        setAuthenticated(false);
      }

      const evData = await evRes.json();
      if (evData.events) {
        setEventsList(evData.events);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortal();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setIsSavingProfile(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save profile.");
      setProfileMsg({ type: "success", text: "Profile updated! Future bookings will auto-fill." });
    } catch (err: any) {
      setProfileMsg({ type: "error", text: err.message });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setAuthenticated(false);
    router.refresh();
  };

  const handleDeleteAccount = async () => {
    try {
      setIsDeletingAccount(true);
      setProfileMsg(null);
      const res = await fetch("/api/account/profile", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete account.");
      const supabase = createClient();
      await supabase.auth.signOut().catch(() => {});
      setAuthenticated(false);
      setShowDeleteConfirm(false);
      router.push("/");
      router.refresh();
    } catch (err: any) {
      setProfileMsg({ type: "error", text: err.message || "Could not delete account." });
      setShowDeleteConfirm(false);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 w-full">
        {loading ? (
          <div className="space-y-5">
            <div className="bg-white border border-border-subtle rounded-card p-6 flex items-center gap-4">
              <SkeletonCircle className="w-12 h-12" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-3.5 w-64" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Skeleton className="h-44 w-full rounded-card" />
              <Skeleton className="h-44 w-full rounded-card" />
            </div>
          </div>
        ) : !authenticated ? (
          <div className="max-w-lg mx-auto bg-white border border-border-default rounded-card-lg p-7 sm:p-9 text-center shadow-card space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-accent-primary-soft text-[#B45309] flex items-center justify-center mx-auto">
              <User className="w-7 h-7" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-accent-secondary block mb-1">
                AWS Student Builder Group · LJIET
              </span>
              <h1 className="text-2xl font-black font-display text-content-primary">
                Attendee Account Portal
              </h1>
              <p className="text-xs sm:text-sm text-content-secondary mt-2 leading-relaxed">
                Sign in or create a free account to view all your AWS event QR passes, download PDF tickets anytime, and book events with 1-click auto-fill.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Button href="/account/login" size="md" pill={false} icon={<LogIn className="w-4 h-4" />} className="flex-1">
                Sign In
              </Button>
              <Button href="/account/register" variant="secondary" size="md" pill={false} icon={<UserPlus className="w-4 h-4" />} className="flex-1">
                Create Account
              </Button>
            </div>

            <div className="pt-3 border-t border-border-subtle">
              <Link href="/booking" className="text-xs font-semibold text-content-muted hover:text-content-primary">
                Or continue booking without an account (Guest Mode) &rarr;
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Portal Header */}
            <div className="aws-hero-band rounded-card-lg p-6 sm:p-7 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#FF9900] block">
                  Attendee Account Portal
                </span>
                <h1 className="text-2xl sm:text-3xl font-black font-display mt-1">
                  Welcome, {profile.fullName || userEmail.split("@")[0]}
                </h1>
                <p className="text-xs text-slate-300 mt-1">
                  {userEmail} · {bookings.length} registered event{bookings.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Button href="/booking" size="sm" pill={false} withArrow={true}>
                  Book Another Event
                </Button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-button bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: My Passes + Quick Book */}
              <div className="lg:col-span-7 space-y-6">
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-black font-display text-content-primary flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-accent-primary" />
                      <span>My Event Passes ({bookings.length})</span>
                    </h2>
                  </div>

                  {bookings.length === 0 ? (
                    <div className="bg-white border border-border-subtle rounded-card p-8 text-center space-y-3">
                      <QrCode className="w-8 h-8 text-content-muted mx-auto" />
                      <p className="text-xs text-content-secondary">
                        You haven&apos;t booked any AWS events yet under <strong>{userEmail}</strong>.
                      </p>
                      <Button href="/booking" size="sm" pill={false}>
                        Browse &amp; Book Upcoming Events
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {bookings.map((b) => {
                        const pass = Array.isArray(b.passes) ? b.passes[0] : b.passes;
                        const ev = Array.isArray(b.events) ? b.events[0] : b.events;
                        const payment = Array.isArray(b.payments) ? b.payments[0] : b.payments;
                        const eventTitle = pass?.event_title || ev?.title || "AWS Event";
                        const isExpanded = expandedBookingId === b.id;

                        return (
                          <div
                            key={b.id}
                            className="bg-white border border-border-subtle rounded-card p-4 sm:p-5 shadow-subtle space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                      b.status === "CONFIRMED"
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                        : b.status === "APPROVED_UNPAID"
                                          ? "bg-sky-50 text-sky-700 border border-sky-200"
                                          : "bg-amber-50 text-amber-700 border border-amber-200"
                                    }`}
                                  >
                                    {b.status === "CONFIRMED"
                                      ? "Confirmed"
                                      : b.status === "PENDING_APPROVAL"
                                        ? "Pending Approval"
                                        : b.status === "APPROVED_UNPAID"
                                          ? "Approved · Pay Now"
                                          : b.status}
                                  </span>
                                  {pass?.entry_status === "ENTERED" && (
                                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold uppercase">
                                      Checked In
                                    </span>
                                  )}
                                  {b.selected_track && (
                                    <span className="px-2 py-0.5 rounded-full bg-bg-elevated text-content-secondary text-[10px] font-semibold">
                                      Track: {b.selected_track}
                                    </span>
                                  )}
                                </div>
                                <h3 className="text-sm font-extrabold text-content-primary">
                                  {eventTitle}
                                </h3>
                                <div className="flex flex-wrap gap-3 text-[11px] text-content-muted mt-1">
                                  {ev?.event_date && (
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="w-3 h-3" /> {ev.event_date} · {ev.event_time}
                                    </span>
                                  )}
                                  {ev?.venue_name && (
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin className="w-3 h-3" /> {ev.venue_name}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="text-sm font-black text-content-primary">
                                  {Number(b.amount) === 0 ? "Free" : `₹${Number(b.amount).toFixed(2)}`}
                                </span>
                                {pass?.pass_code && (
                                  <span className="block font-mono text-[11px] font-bold text-accent-primary">
                                    #{pass.pass_code}
                                  </span>
                                )}
                              </div>
                            </div>

                            {b.status === "PENDING_APPROVAL" && (
                              <div className="pt-2 border-t border-border-subtle flex items-center gap-2 text-xs text-amber-700">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>Waiting for organizer approval. You&apos;ll receive a payment link once approved.</span>
                              </div>
                            )}

                            {b.status === "APPROVED_UNPAID" && (
                              <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-sky-700">
                                  Approved! Complete payment to unlock your QR ticket.
                                </span>
                                <Link
                                  href={`/checkout/booking/${b.id}${b.approval_token ? `?token=${encodeURIComponent(b.approval_token)}` : ""}`}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Pay ₹{Number(b.amount).toFixed(2)} Now</span>
                                  <ArrowRight className="w-3 h-3" />
                                </Link>
                              </div>
                            )}

                            {pass?.id && b.status === "CONFIRMED" && (
                              <>
                                <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBookingId(isExpanded ? null : b.id)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-button bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-bold"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                    <span>{isExpanded ? "Hide Ticket" : "View Ticket & QR"}</span>
                                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  </button>
                                  <Link
                                    href={`/pass/${pass.id}`}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-button bg-bg-elevated hover:bg-bg-soft border border-border-default text-xs font-semibold text-content-primary"
                                  >
                                    <span>Full Page</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </Link>
                                  <a
                                    href={`/api/pass/${pass.id}/pdf`}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-button bg-bg-elevated hover:bg-bg-soft border border-border-default text-xs font-semibold text-content-primary"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Download PDF</span>
                                  </a>
                                </div>

                                {isExpanded && (
                                  <div className="pt-3 border-t border-border-subtle">
                                    <DigitalPass
                                      showActions={false}
                                      pass={{
                                        id: pass.id,
                                        passCode: pass.pass_code,
                                        qrToken: pass.qr_token,
                                        attendeeName: b.full_name,
                                        enrollmentId: b.enrollment_id,
                                        passTypeName: pass.pass_type_name || "Builder Pass",
                                        eventTitle,
                                        eventCategory: ev?.category || "AWS Event",
                                        eventDate: ev?.event_date || "20 Dec 2026",
                                        eventTime: ev?.event_time || "9:00 AM Onwards",
                                        venueName: ev?.venue_name || "LJIET Auditorium",
                                        venueLocation: ev?.venue_location || "Ahmedabad",
                                        department: b.department,
                                        mobileNumber: b.mobile_number,
                                        foodOption: b.food_option || "Not Included",
                                        selectedTrack: b.selected_track || "",
                                        baseAmount: Number(b.base_amount ?? b.amount ?? 0),
                                        discountAmount: Number(b.discount_amount ?? 0),
                                        couponCode: b.coupon_code || null,
                                        convenienceFee: Number(b.convenience_fee ?? 0),
                                        taxAmount: Number(b.tax_amount ?? 0),
                                        taxBreakdown: Array.isArray(b.tax_breakdown_json) ? b.tax_breakdown_json : [],
                                        paidAmount: Number(b.amount ?? 0),
                                        paymentStatus: "Completed",
                                        paymentDate: payment?.created_at
                                          ? new Date(payment.created_at).toISOString().split("T")[0]
                                          : new Date(b.created_at).toISOString().split("T")[0],
                                        txnId:
                                          payment?.provider_payment_id ||
                                          payment?.provider_order_id ||
                                          `AWS-${pass.pass_code}`,
                                      }}
                                    />
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Upcoming Events Quick Book */}
                {eventsList.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-sm font-black font-display text-content-primary">
                      Quick Book Upcoming AWS Events
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {eventsList.slice(0, 4).map((ev) => (
                        <div
                          key={ev.id}
                          className="bg-white border border-border-subtle rounded-card p-4 flex flex-col justify-between gap-2 shadow-subtle"
                        >
                          <div>
                            <span className="text-[10px] font-bold uppercase text-accent-secondary">
                              {ev.category}
                            </span>
                            <h3 className="text-xs font-extrabold text-content-primary mt-0.5 line-clamp-1">
                              {ev.title}
                            </h3>
                            <p className="text-[11px] text-content-muted mt-0.5">
                              {ev.formattedDate.short} · {ev.lowestPrice === 0 ? "Free RSVP" : `From ₹${ev.lowestPrice}`}
                            </p>
                          </div>
                          <Link
                            href={`/booking?event=${encodeURIComponent(ev.slug)}`}
                            className="inline-flex items-center gap-1 text-xs font-bold text-accent-primary hover:underline pt-1"
                          >
                            <span>1-Click Register</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>

              {/* Right Column: Saved Profile Settings */}
              <div className="lg:col-span-5">
                <div className="bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-4">
                  <div>
                    <h2 className="text-base font-black font-display text-content-primary flex items-center gap-2">
                      <User className="w-4 h-4 text-accent-secondary" />
                      <span>Saved Booking Profile</span>
                    </h2>
                    <p className="text-[11px] text-content-muted mt-0.5">
                      These details auto-fill whenever you book a new event.
                    </p>
                  </div>

                  {profileMsg && (
                    <div
                      className={`p-3 rounded-input text-xs font-semibold flex items-center gap-2 ${
                        profileMsg.type === "success"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-semantic-danger-soft text-semantic-danger border border-semantic-danger/30"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{profileMsg.text}</span>
                    </div>
                  )}

                  <form onSubmit={handleSaveProfile} className="space-y-3">
                    <div>
                      <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={profile.fullName}
                        onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                        className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                        Enrollment / Roll No.
                      </label>
                      <input
                        type="text"
                        value={profile.enrollmentId}
                        onChange={(e) => setProfile({ ...profile, enrollmentId: e.target.value.toUpperCase() })}
                        className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs font-mono uppercase"
                      />
                    </div>
                    <BranchSelect
                      value={profile.department}
                      onChange={(val) => setProfile({ ...profile, department: val })}
                      required={false}
                    />
                    <div>
                      <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        value={profile.mobileNumber}
                        onChange={(e) => setProfile({ ...profile, mobileNumber: e.target.value })}
                        placeholder="9876543210"
                        className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                        Default Gender
                      </label>
                      <select
                        value={profile.defaultGender}
                        onChange={(e) => setProfile({ ...profile, defaultGender: e.target.value })}
                        className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs font-semibold"
                      >
                        {GENDER_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button type="submit" size="sm" pill={false} loading={isSavingProfile} icon={<Save className="w-3.5 h-3.5" />} className="w-full">
                      Save Profile
                    </Button>
                  </form>
                </div>

                {/* Account Deletion Card */}
                <div className="mt-4 bg-white border border-semantic-danger/30 rounded-card p-5 shadow-subtle space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-semantic-danger shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-xs font-black text-content-primary uppercase tracking-wider">
                        Delete Account
                      </h3>
                      <p className="text-[11px] text-content-muted mt-1 leading-relaxed">
                        Permanently remove your portal login and saved profile ({userEmail}). Existing issued QR passes remain valid via their pass links.
                      </p>
                    </div>
                  </div>

                  {!showDeleteConfirm ? (
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(true)}
                      className="w-full py-2 px-3 rounded-input border border-semantic-danger/40 bg-semantic-danger-soft text-semantic-danger hover:bg-semantic-danger hover:text-white text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete My Account</span>
                    </button>
                  ) : (
                    <div className="p-3 rounded-input bg-semantic-danger-soft border border-semantic-danger/30 space-y-2.5">
                      <p className="text-[11px] font-bold text-semantic-danger">
                        Are you sure? This action cannot be undone.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowDeleteConfirm(false)}
                          disabled={isDeletingAccount}
                          className="flex-1 py-1.5 px-2.5 rounded-input bg-white border border-border-default text-xs font-semibold text-content-secondary"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleDeleteAccount}
                          disabled={isDeletingAccount}
                          className="flex-1 py-1.5 px-2.5 rounded-input bg-semantic-danger text-white text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          {isDeletingAccount ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                          <span>{isDeletingAccount ? "Deleting..." : "Confirm Delete"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
