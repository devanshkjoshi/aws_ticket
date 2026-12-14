"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  User,
  CreditCard,
  Phone,
  Mail,
  Lock,
  AlertCircle,
  AlertTriangle,
  Utensils,
  Leaf,
  Calendar,
  MapPin,
  Loader2,
  UserCheck,
  Info,
  Layers,
  Tag,
  Clock,
} from "lucide-react";
import { Button } from "@/components/common/Button";
import {
  validateIndianMobileNumber,
  GENDER_OPTIONS,
  GenderOption,
} from "@/lib/validators";
import { BranchSelect } from "@/components/booking/BranchSelect";
import { RulesAgreementCheckbox } from "@/components/booking/RulesAgreementCheckbox";
import {
  DEFAULT_BOOKING_FORM_CONFIG,
  parseBookingFormConfig,
  type AwsEventItem,
} from "@/lib/event-config";
import { calculateOrderPricing, formatInr, type CouponInput } from "@/lib/pricing";

function BookingPageContent({ initialEvents }: { initialEvents: AwsEventItem[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryEventSlug = searchParams.get("event");
  const queryPassTypeId = searchParams.get("passType");

  const defaultMatched =
    (queryEventSlug &&
      initialEvents.find((e) => e.slug === queryEventSlug || e.id === queryEventSlug)) ||
    initialEvents.find((e) => e.isFeatured) ||
    initialEvents[0] ||
    null;

  const defaultTier =
    (queryPassTypeId &&
      defaultMatched?.passTypes.find((pt) => pt.id === queryPassTypeId)) ||
    defaultMatched?.passTypes[0] ||
    null;

  const [eventsList, setEventsList] = useState<AwsEventItem[]>(initialEvents);
  const [selectedEventId, setSelectedEventId] = useState<string>(defaultMatched?.id || "");
  const [selectedPassTypeId, setSelectedPassTypeId] = useState<string>(defaultTier?.id || "");
  const [selectedTrack, setSelectedTrack] = useState<string>(defaultMatched?.tracks?.[0]?.name || "");
  const [customAnswers, setCustomAnswers] = useState<Record<string, any>>({});
  const [accountUser, setAccountUser] = useState<{ email: string; name?: string } | null>(null);
  const [isLoadingEvents, setIsLoadingEvents] = useState(initialEvents.length === 0);

  const [formData, setFormData] = useState({
    fullName: "",
    department: "",
    enrollmentId: "",
    mobileNumber: "",
    email: "",
    gender: "" as GenderOption | "",
    foodOption: defaultMatched?.foodOptions?.[0] || "Regular",
    yearSemester: "1st Year",
  });

  const [rulesAgreed, setRulesAgreed] = useState(false);
  const [rulesError, setRulesError] = useState(false);
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Coupon & Discount State
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponInput | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponMsg, setCouponMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (initialEvents.length > 0) {
      const matchedEvent =
        (queryEventSlug &&
          initialEvents.find((e) => e.slug === queryEventSlug || e.id === queryEventSlug)) ||
        initialEvents.find((e) => e.isFeatured) ||
        initialEvents[0];
      if (matchedEvent) {
        setSelectedEventId(matchedEvent.id);
        if (matchedEvent.tracks?.length > 0) {
          setSelectedTrack(matchedEvent.tracks[0].name);
        }
        if (matchedEvent.foodOptions?.length > 0) {
          setFormData((prev) => ({ ...prev, foodOption: matchedEvent.foodOptions[0] }));
        }
        const matchedTier =
          (queryPassTypeId &&
            matchedEvent.passTypes.find((pt) => pt.id === queryPassTypeId)) ||
          matchedEvent.passTypes[0];
        if (matchedTier) {
          setSelectedPassTypeId(matchedTier.id);
        }
      }
    } else {
      fetch("/api/events", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => {
          if (data.events && Array.isArray(data.events) && data.events.length > 0) {
            const list: AwsEventItem[] = data.events;
            setEventsList(list);
            const matchedEvent =
              (queryEventSlug &&
                list.find((e) => e.slug === queryEventSlug || e.id === queryEventSlug)) ||
              list.find((e) => e.isFeatured) ||
              list[0];
            setSelectedEventId(matchedEvent.id);
            if (matchedEvent.tracks?.length > 0) {
              setSelectedTrack(matchedEvent.tracks[0].name);
            }
            if (matchedEvent.foodOptions?.length > 0) {
              setFormData((prev) => ({ ...prev, foodOption: matchedEvent.foodOptions[0] }));
            }
            const matchedTier =
              (queryPassTypeId &&
                matchedEvent.passTypes.find((pt) => pt.id === queryPassTypeId)) ||
              matchedEvent.passTypes[0];
            if (matchedTier) {
              setSelectedPassTypeId(matchedTier.id);
            }
          }
        })
        .catch(() => {})
        .finally(() => setIsLoadingEvents(false));
    }

    // Auto-fill from signed-in Attendee Portal profile (guest checkout remains open)
    fetch("/api/account/profile", { cache: "no-store" })
      .then((r) => r.json())
      .then((acc) => {
        if (acc.authenticated && acc.user) {
          setAccountUser({ email: acc.user.email, name: acc.profile?.full_name });
          const p = acc.profile || {};
          setFormData((prev) => ({
            ...prev,
            fullName: prev.fullName || p.full_name || "",
            enrollmentId: prev.enrollmentId || p.enrollment_id || "",
            department: prev.department || p.department || "",
            mobileNumber: prev.mobileNumber || p.mobile_number || "",
            email: prev.email || acc.user.email || p.email || "",
            gender: prev.gender || p.default_gender || "",
          }));
        }
      })
      .catch(() => {});
  }, [initialEvents, queryEventSlug, queryPassTypeId]);

  const selectedEvent =
    eventsList.find((e) => e.id === selectedEventId) || eventsList[0] || null;

  const selectedFormConfig = selectedEvent
    ? selectedEvent.formConfig ||
      parseBookingFormConfig(selectedEvent.customFields, selectedEvent.collectGender)
    : DEFAULT_BOOKING_FORM_CONFIG;

  const selectedTier =
    selectedEvent?.passTypes.find((pt) => pt.id === selectedPassTypeId) ||
    selectedEvent?.passTypes[0] ||
    null;

  const handleEventChange = (newEventId: string) => {
    setSelectedEventId(newEventId);
    const ev = eventsList.find((e) => e.id === newEventId);
    if (ev && ev.passTypes.length > 0) {
      setSelectedPassTypeId(ev.passTypes[0].id);
    } else {
      setSelectedPassTypeId("");
    }
    setSelectedTrack(ev?.tracks?.[0]?.name || "");
    setCustomAnswers({});
    if (ev?.foodOptions?.length) {
      setFormData((prev) => ({ ...prev, foodOption: ev.foodOptions[0] }));
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    if (name === "mobileNumber") {
      setMobileError(null);
    }
    setFormData((prev) => ({
      ...prev,
      [name]: name === "enrollmentId" ? value.toUpperCase() : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setMobileError(null);
    setRulesError(false);

    const sf = selectedFormConfig.standardFields;

    if (!formData.fullName || !formData.email) {
      setErrorMessage("Please fill in your Full Name and Email Address.");
      return;
    }

    if (sf.gender.enabled && sf.gender.required && !formData.gender) {
      setErrorMessage(`Please select your ${sf.gender.label || "Gender"} (Male, Female, or Other).`);
      return;
    }

    if (sf.department.enabled && sf.department.required && !formData.department.trim()) {
      setErrorMessage(`Please enter or select your ${sf.department.label || "Branch / Department"}.`);
      return;
    }

    if (sf.enrollmentId.enabled && sf.enrollmentId.required && !formData.enrollmentId.trim()) {
      setErrorMessage(`Please enter your ${sf.enrollmentId.label || "Enrollment ID"}.`);
      return;
    }

    if (sf.mobileNumber.enabled && sf.mobileNumber.required && !formData.mobileNumber.trim()) {
      setErrorMessage(`Please enter your ${sf.mobileNumber.label || "Mobile Number"}.`);
      return;
    }

    if (selectedEvent?.hasFoodOption && !formData.foodOption) {
      setErrorMessage("Please select your Food Option.");
      return;
    }

    if (selectedFormConfig.customFields.length > 0) {
      for (const cf of selectedFormConfig.customFields) {
        if (cf.required) {
          const val = customAnswers[cf.id];
          if (val === undefined || val === null || String(val).trim() === "" || val === false) {
            setErrorMessage(`Please fill in required field: ${cf.label}`);
            return;
          }
        }
      }
    }

    let cleanedMobile = formData.mobileNumber.trim();
    if (sf.mobileNumber.enabled && (sf.mobileNumber.required || cleanedMobile.length > 0)) {
      const mobileCheck = validateIndianMobileNumber(formData.mobileNumber);
      if (!mobileCheck.isValid) {
        const err =
          mobileCheck.error ||
          "Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.";
        setMobileError(err);
        setErrorMessage(err);
        return;
      }
      cleanedMobile = mobileCheck.cleanNumber;
    }

    if (selectedFormConfig.requireRulesAgreement !== false && !rulesAgreed) {
      setRulesError(true);
      setErrorMessage(
        "Please check the confirmation box agreeing to the AWS Event Rules and Terms & Conditions."
      );
      return;
    }

    try {
      setIsSubmitting(true);

      const res = await fetch("/api/booking/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          foodOption: selectedEvent?.hasFoodOption ? formData.foodOption : null,
          mobileNumber: cleanedMobile,
          eventId: selectedEvent?.id,
          eventSlug: selectedEvent?.slug,
          passTypeId: selectedTier?.id,
          selectedTrack,
          customAnswers,
          couponCode: appliedCoupon?.code || "",
          rulesAgreed: true,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create booking order.");
      }

      if (data.requiresApproval) {
        router.push(
          `/booking/pending-approval?bookingId=${encodeURIComponent(data.bookingId || "")}&event=${encodeURIComponent(data.eventTitle || "")}&tier=${encodeURIComponent(data.passTypeName || "")}`
        );
        return;
      }

      if (data.isFree && data.passId) {
        router.push(`/payment-success?passId=${encodeURIComponent(data.passId)}`);
        return;
      }

      sessionStorage.setItem("aws_sbg_order_data", JSON.stringify(data));
      router.push(`/payment?orderId=${data.orderId}`);
    } catch (err: any) {
      setErrorMessage(err.message || "An error occurred while creating booking.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const now = new Date();
  const isEnded = Boolean(
    selectedEvent?.salesEndAt && now > new Date(selectedEvent.salesEndAt)
  );
  const isNotStarted = Boolean(
    selectedEvent?.salesStartAt && now < new Date(selectedEvent.salesStartAt)
  );
  const canBook = Boolean(selectedEvent?.isSalesActive && !isEnded && !isNotStarted);
  const selectedTrackObj = selectedEvent?.tracks?.find((t) => t.name === selectedTrack) || null;
  const hasTrackFeeOverride =
    selectedTrackObj !== null &&
    selectedTrackObj.price !== undefined &&
    selectedTrackObj.price !== null &&
    !Number.isNaN(Number(selectedTrackObj.price));
  const effectivePrice = hasTrackFeeOverride
    ? Math.max(0, Number(selectedTrackObj!.price))
    : selectedTier
      ? selectedTier.effectivePrice
      : 0;

  const orderPricing = calculateOrderPricing({
    basePrice: effectivePrice,
    convenienceFee: selectedEvent?.convenienceFee || 0,
    taxRatePercent: selectedEvent?.taxRatePercent || 0,
    taxLabel: selectedEvent?.taxLabel || "GST",
    taxApplyOn: selectedEvent?.taxApplyOn || "TICKET_AND_FEE",
    coupon: appliedCoupon,
  });

  const handleApplyCoupon = async () => {
    if (!couponCodeInput.trim()) return;
    setCouponLoading(true);
    setCouponMsg(null);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCodeInput.trim(),
          eventId: selectedEvent?.id,
          basePrice: effectivePrice,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setAppliedCoupon(null);
        setCouponMsg({ type: "error", text: data.error || "Invalid coupon code." });
      } else {
        setAppliedCoupon(data.coupon);
        setCouponMsg({ type: "success", text: data.message || "Coupon applied!" });
      }
    } catch {
      setCouponMsg({ type: "error", text: "Failed to validate coupon." });
    } finally {
      setCouponLoading(false);
    }
  };

  return (
    <main className="flex-1 max-w-md mx-auto px-4 py-8 sm:py-12 w-full">
      <div className="text-center mb-6">
        <span className="text-[11px] font-bold uppercase tracking-widest text-accent-secondary block mb-1">
          AWS Student Builder Group · LJIET
        </span>
        <h1 className="text-2xl sm:text-3xl font-black font-display text-content-primary">
          {selectedFormConfig.formTitle?.trim() || "Register for AWS Events"}
        </h1>
        <p className="text-xs text-content-secondary mt-1">
          {selectedFormConfig.formSubtitle?.trim() ||
            "Select an event & pass tier below to receive your instant QR pass."}
        </p>
      </div>

      {/* Optional Account Portal Banner */}
      <div className="mb-4 p-3 rounded-card bg-white border border-border-subtle flex items-center justify-between gap-2 text-xs shadow-subtle">
        {accountUser ? (
          <>
            <span className="flex items-center gap-1.5 text-emerald-700 font-semibold truncate">
              <UserCheck className="w-4 h-4 shrink-0" />
              <span className="truncate">Signed in as {accountUser.name || accountUser.email}</span>
            </span>
            <Link href="/portal" className="text-accent-secondary font-bold hover:underline shrink-0">
              My Passes
            </Link>
          </>
        ) : (
          <>
            <span className="text-content-secondary">Book faster with a saved profile or continue as guest.</span>
            <Link
              href={`/account/login?redirect=${encodeURIComponent(queryEventSlug ? `/booking?event=${queryEventSlug}` : "/booking")}`}
              className="text-accent-primary font-bold hover:underline shrink-0"
            >
              Sign In
            </Link>
          </>
        )}
      </div>

      {/* Event Selector Card */}
      <div className="mb-5 p-4 rounded-card bg-white border border-border-default shadow-subtle space-y-3">
        <label className="block text-xs font-bold text-content-primary">
          1. Choose AWS Event <span className="text-accent-primary">*</span>
        </label>

        {isLoadingEvents ? (
          <div className="flex items-center gap-2 text-xs text-content-muted py-2">
            <Loader2 className="w-4 h-4 animate-spin text-accent-primary" />
            <span>Loading available AWS events...</span>
          </div>
        ) : (
          <>
            <select
              value={selectedEvent?.id || ""}
              onChange={(e) => handleEventChange(e.target.value)}
              className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2.5 text-sm font-semibold text-content-primary focus:outline-none focus:border-accent-primary"
            >
              {eventsList.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.lowestPrice === 0 ? "Free RSVP" : `From ₹${ev.lowestPrice}`})
                </option>
              ))}
            </select>

            {selectedEvent && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-content-secondary pt-1">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-accent-primary" />
                  {selectedEvent.formattedDate.short} · {selectedEvent.eventTime}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-accent-secondary" />
                  {selectedEvent.venueName}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Sales Paused / Ended Alerts */}
      {selectedEvent && !selectedEvent.isSalesActive && (
        <div className="mb-5 bg-semantic-warning-soft border border-semantic-warning/40 rounded-input p-3.5 flex items-start gap-2.5 text-xs text-semantic-warning">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block">Registrations Currently Paused</span>
            <span className="text-content-secondary text-[11px] mt-0.5 block">
              Organizers have temporarily paused bookings for this event.
            </span>
          </div>
        </div>
      )}

      {selectedEvent && isEnded && (
        <div className="mb-5 bg-semantic-danger-soft border border-semantic-danger/40 rounded-input p-3.5 flex items-start gap-2.5 text-xs text-semantic-danger">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block">Registrations Have Ended</span>
            <span className="text-content-secondary text-[11px] mt-0.5 block">
              The registration deadline for this event has passed.
            </span>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="mb-5 bg-semantic-danger-soft border border-semantic-danger/40 rounded-input p-3 flex items-start gap-2.5 text-xs text-semantic-danger">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Attendee Registration Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Full Name */}
        <div>
          <label className="block text-xs font-semibold text-content-secondary mb-1.5">
            {selectedFormConfig.standardFields.fullName.label || "Full Name"} <span className="text-accent-primary">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-content-muted">
              <User className="w-4 h-4" />
            </div>
            <input
              type="text"
              name="fullName"
              value={formData.fullName}
              onChange={handleChange}
              placeholder={selectedFormConfig.standardFields.fullName.placeholder || "Riya Patel"}
              required
              className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-3 text-sm text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary focus:ring-2 focus:ring-accent-primary-soft transition-all"
            />
          </div>
        </div>

        {/* Gender (Conditional per event config) */}
        {selectedFormConfig.standardFields.gender.enabled && (
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1.5">
              {selectedFormConfig.standardFields.gender.label || "Gender"}{" "}
              {selectedFormConfig.standardFields.gender.required && (
                <span className="text-accent-primary">*</span>
              )}
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {GENDER_OPTIONS.map((g) => {
                const isSelected = formData.gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, gender: g }))}
                    className={`py-2.5 px-3 rounded-input text-xs font-bold border transition-all flex items-center justify-center gap-2 select-none ${
                      isSelected
                        ? "bg-accent-primary-soft border-accent-primary text-content-primary ring-1 ring-accent-primary"
                        : "bg-white border-border-default text-content-secondary hover:text-content-primary"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full transition-all ${
                        isSelected ? "bg-accent-primary scale-125" : "bg-content-muted/40"
                      }`}
                    />
                    <span>{g}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Branch / Department / Organization */}
        {selectedFormConfig.standardFields.department.enabled &&
          (selectedFormConfig.standardFields.department.mode === "text" ? (
            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                {selectedFormConfig.standardFields.department.label || "Department / Organization"}{" "}
                {selectedFormConfig.standardFields.department.required && (
                  <span className="text-accent-primary">*</span>
                )}
              </label>
              <input
                type="text"
                name="department"
                value={formData.department}
                onChange={handleChange}
                placeholder={
                  selectedFormConfig.standardFields.department.placeholder ||
                  "e.g. Computer Engineering / Organization"
                }
                required={selectedFormConfig.standardFields.department.required}
                className="w-full bg-white border border-border-default rounded-input px-3.5 py-3 text-sm text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary focus:ring-2 focus:ring-accent-primary-soft transition-all"
              />
            </div>
          ) : (
            <BranchSelect
              value={formData.department}
              onChange={(selectedBranch) => {
                setFormData((prev) => ({ ...prev, department: selectedBranch }));
              }}
              label={selectedFormConfig.standardFields.department.label || "Branch"}
              placeholder={
                selectedFormConfig.standardFields.department.placeholder || "Select your branch"
              }
              required={selectedFormConfig.standardFields.department.required}
            />
          ))}

        {/* Attendee / Enrollment ID */}
        {selectedFormConfig.standardFields.enrollmentId.enabled && (
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1.5">
              {selectedFormConfig.standardFields.enrollmentId.label || "Attendee / Enrollment ID"}{" "}
              {selectedFormConfig.standardFields.enrollmentId.required && (
                <span className="text-accent-primary">*</span>
              )}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-content-muted">
                <CreditCard className="w-4 h-4" />
              </div>
              <input
                type="text"
                name="enrollmentId"
                value={formData.enrollmentId}
                onChange={handleChange}
                placeholder={
                  selectedFormConfig.standardFields.enrollmentId.placeholder ||
                  "AWS-2026-01 or Roll No."
                }
                required={selectedFormConfig.standardFields.enrollmentId.required}
                className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-3 text-sm text-content-primary placeholder:text-content-muted uppercase font-mono focus:outline-none focus:border-accent-primary focus:ring-2 focus:ring-accent-primary-soft transition-all"
              />
            </div>
          </div>
        )}

        {/* Mobile Number */}
        {selectedFormConfig.standardFields.mobileNumber.enabled && (
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1.5">
              {selectedFormConfig.standardFields.mobileNumber.label || "Mobile Number"}{" "}
              {selectedFormConfig.standardFields.mobileNumber.required && (
                <span className="text-accent-primary">*</span>
              )}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-content-muted">
                <Phone className="w-4 h-4" />
              </div>
              <input
                type="tel"
                name="mobileNumber"
                value={formData.mobileNumber}
                onChange={handleChange}
                onBlur={() => {
                  if (formData.mobileNumber.trim()) {
                    const check = validateIndianMobileNumber(formData.mobileNumber);
                    setMobileError(check.isValid ? null : check.error || "Invalid mobile number.");
                  }
                }}
                maxLength={15}
                placeholder={selectedFormConfig.standardFields.mobileNumber.placeholder || "98765 43210"}
                required={selectedFormConfig.standardFields.mobileNumber.required}
                className={`w-full bg-white border rounded-input pl-10 pr-3.5 py-3 text-sm text-content-primary placeholder:text-content-muted focus:outline-none focus:ring-2 transition-all ${
                  mobileError
                    ? "border-semantic-danger focus:border-semantic-danger focus:ring-semantic-danger/20"
                    : "border-border-default focus:border-accent-primary focus:ring-accent-primary-soft"
                }`}
              />
            </div>
            {mobileError && (
              <p className="mt-1.5 text-[11px] text-semantic-danger flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{mobileError}</span>
              </p>
            )}
          </div>
        )}

        {/* Email Address */}
        <div>
          <label className="block text-xs font-semibold text-content-secondary mb-1.5">
            {selectedFormConfig.standardFields.email.label || "Email Address"} <span className="text-accent-primary">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-content-muted">
              <Mail className="w-4 h-4" />
            </div>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder={selectedFormConfig.standardFields.email.placeholder || "riya@example.com"}
              required
              className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-3 text-sm text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary focus:ring-2 focus:ring-accent-primary-soft transition-all"
            />
          </div>
        </div>

        {/* Extra Event Info / Notes */}
        {selectedEvent?.extraInfo && (
          <div className="p-3.5 rounded-card bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <span className="font-bold block mb-0.5">Important Event Info</span>
              <p className="text-[11px] leading-relaxed">{selectedEvent.extraInfo}</p>
            </div>
          </div>
        )}

        {/* Food Option (Configurable per event) */}
        {selectedEvent?.hasFoodOption ? (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-content-secondary">
                Food Option <span className="text-accent-primary">*</span>
              </label>
              <span className="text-[11px] text-content-muted">
                Meal / Refreshments
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(selectedEvent.foodOptions.length > 0 ? selectedEvent.foodOptions : ["Regular", "Jain"]).map((opt) => {
                const isSelected = formData.foodOption === opt;
                const Icon = opt.toLowerCase().includes("jain") || opt.toLowerCase().includes("vegan") ? Leaf : Utensils;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, foodOption: opt }))}
                    className={`p-3 rounded-card text-left border transition-all relative flex items-center gap-2.5 select-none ${
                      isSelected
                        ? "bg-accent-primary-soft border-accent-primary ring-1 ring-accent-primary"
                        : "bg-white border-border-default text-content-secondary"
                    }`}
                  >
                    <div
                      className={`p-1.5 rounded-lg ${
                        isSelected ? "bg-accent-primary text-[#16191F]" : "bg-bg-elevated text-content-muted"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-sm font-bold text-content-primary">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-input bg-bg-elevated/60 border border-border-subtle text-[11px] text-content-muted flex items-center gap-2">
            <Utensils className="w-3.5 h-3.5 shrink-0" />
            <span>No food/meal selection required for this session.</span>
          </div>
        )}

        {/* Track Selection Cards (replaces dropdown, supports per-track fees) */}
        {selectedEvent && selectedEvent.tracks && selectedEvent.tracks.length > 0 && (
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-content-secondary flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-accent-secondary" />
              <span>Choose Your Track</span>
            </label>
            <div className="grid grid-cols-1 gap-2.5">
              {selectedEvent.tracks.map((tr) => {
                const isSelected = selectedTrack === tr.name;
                const trHasFee =
                  tr.price !== undefined && tr.price !== null && !Number.isNaN(Number(tr.price));
                return (
                  <button
                    key={tr.name}
                    type="button"
                    onClick={() => setSelectedTrack(tr.name)}
                    className={`w-full text-left rounded-card p-3.5 border-2 transition-all cursor-pointer ${
                      isSelected
                        ? "bg-accent-primary-soft/50 border-accent-primary ring-1 ring-accent-primary shadow-subtle"
                        : "bg-white border-border-subtle hover:border-border-default"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center p-0.5 shrink-0 ${
                            isSelected ? "border-accent-primary" : "border-border-default"
                          }`}
                        >
                          {isSelected && <div className="w-2 h-2 rounded-full bg-accent-primary" />}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-sm text-content-primary">{tr.name}</span>
                            {tr.badge && (
                              <span className="px-2 py-0.5 rounded-full bg-white border border-border-subtle text-[10px] font-bold text-accent-secondary uppercase">
                                {tr.badge}
                              </span>
                            )}
                          </div>
                          {tr.description && (
                            <p className="text-[11px] text-content-secondary mt-0.5 leading-snug">
                              {tr.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {trHasFee && (
                        <span className="px-2.5 py-1 rounded-full bg-white border border-border-default text-xs font-black text-content-primary shrink-0">
                          {Number(tr.price) === 0 ? "Free" : `₹${Number(tr.price)}`}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Dynamic Event-Specific Custom Fields */}
        {selectedFormConfig.customFields.length > 0 && (
          <div className="space-y-3 pt-1">
            {selectedFormConfig.customFields.map((cf) => (
              <div key={cf.id}>
                {cf.type !== "checkbox" && (
                  <label className="block text-xs font-semibold text-content-secondary mb-1">
                    {cf.label} {cf.required && <span className="text-accent-primary">*</span>}
                  </label>
                )}

                {cf.type === "select" ? (
                  <select
                    required={Boolean(cf.required)}
                    value={customAnswers[cf.id] || ""}
                    onChange={(e) =>
                      setCustomAnswers((prev) => ({ ...prev, [cf.id]: e.target.value }))
                    }
                    className="w-full bg-white border border-border-default rounded-input px-3.5 py-2.5 text-sm text-content-primary"
                  >
                    <option value="">Select {cf.label}...</option>
                    {(cf.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : cf.type === "radio" ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(cf.options || []).map((opt) => {
                      const active = customAnswers[cf.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setCustomAnswers((prev) => ({ ...prev, [cf.id]: opt }))
                          }
                          className={`py-2 px-3 rounded-input text-xs font-bold border transition-all text-center ${
                            active
                              ? "bg-accent-primary-soft border-accent-primary text-content-primary ring-1 ring-accent-primary"
                              : "bg-white border-border-default text-content-secondary hover:text-content-primary"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : cf.type === "textarea" ? (
                  <textarea
                    rows={2}
                    required={Boolean(cf.required)}
                    placeholder={cf.placeholder || ""}
                    value={customAnswers[cf.id] || ""}
                    onChange={(e) =>
                      setCustomAnswers((prev) => ({ ...prev, [cf.id]: e.target.value }))
                    }
                    className="w-full bg-white border border-border-default rounded-input px-3.5 py-2.5 text-sm text-content-primary"
                  />
                ) : cf.type === "checkbox" ? (
                  <label className="flex items-center gap-2 text-xs font-semibold text-content-primary cursor-pointer p-2.5 rounded-input bg-bg-elevated/50 border border-border-subtle">
                    <input
                      type="checkbox"
                      checked={Boolean(customAnswers[cf.id])}
                      onChange={(e) =>
                        setCustomAnswers((prev) => ({ ...prev, [cf.id]: e.target.checked }))
                      }
                      className="rounded accent-accent-primary"
                    />
                    <span>
                      {cf.label} {cf.required && <span className="text-accent-primary">*</span>}
                    </span>
                  </label>
                ) : (
                  <input
                    type={
                      cf.type === "number" ||
                      cf.type === "email" ||
                      cf.type === "url" ||
                      cf.type === "date"
                        ? cf.type
                        : "text"
                    }
                    required={Boolean(cf.required)}
                    placeholder={cf.placeholder || ""}
                    value={customAnswers[cf.id] || ""}
                    onChange={(e) =>
                      setCustomAnswers((prev) => ({ ...prev, [cf.id]: e.target.value }))
                    }
                    className="w-full bg-white border border-border-default rounded-input px-3.5 py-2.5 text-sm text-content-primary"
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {/* Pass Tier Selector */}
        {selectedEvent && selectedEvent.passTypes.length > 0 && (
          <div className="pt-2 space-y-2">
            <label className="block text-xs font-semibold text-content-secondary">
              2. Select Pass Tier
            </label>

            <div className="space-y-2.5">
              {selectedEvent.passTypes.map((tier) => {
                const isSelected = selectedTier?.id === tier.id;
                const isFree = tier.effectivePrice === 0;
                const isTierClosed = tier.salesStatus && tier.salesStatus !== "OPEN";
                const hasSavings = tier.effectivePrice < tier.price;
                const promoBadge = tier.activeOffer
                  ? `${tier.activeOffer.badge} · Save ₹${tier.activeOffer.savings}`
                  : tier.earlyBird?.isActive
                  ? `⚡ Early Bird · Save ₹${tier.earlyBird.discountAmount}`
                  : null;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    disabled={Boolean(isTierClosed)}
                    onClick={() => setSelectedPassTypeId(tier.id)}
                    className={`w-full text-left bg-white border-2 rounded-card p-4 transition-all ${
                      isTierClosed
                        ? "opacity-55 cursor-not-allowed border-border-subtle"
                        : isSelected
                        ? "border-accent-primary ring-1 ring-accent-primary shadow-subtle cursor-pointer"
                        : "border-border-subtle hover:border-border-default cursor-pointer"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center p-0.5 ${
                            isSelected ? "border-accent-primary" : "border-border-default"
                          }`}
                        >
                          {isSelected && <div className="w-2 h-2 rounded-full bg-accent-primary" />}
                        </div>
                        <div>
                          <span className="font-bold text-sm text-content-primary">{tier.name}</span>
                          {promoBadge && (
                            <span className="block text-[10px] text-semantic-success font-bold mt-0.5">
                              {promoBadge}
                            </span>
                          )}
                          {isTierClosed && (
                            <span className="block text-[10px] text-semantic-danger font-bold mt-0.5">
                              {tier.salesStatus === "UPCOMING" && tier.salesStartAt
                                ? `Opens ${new Date(tier.salesStartAt).toLocaleString()}`
                                : tier.salesStatus === "SOLD_OUT"
                                ? "Sold Out"
                                : "Sales Closed"}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        {hasSavings && (
                          <span className="line-through text-content-muted text-xs font-bold mr-1.5">
                            ₹{tier.price}
                          </span>
                        )}
                        <span className="font-black font-display text-lg text-content-primary">
                          {isFree ? "Free" : `₹${tier.effectivePrice}`}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-content-muted mt-1.5 pl-6 leading-relaxed">
                      {tier.description}
                    </p>
                    {tier.requiresApproval && (
                      <div className="mt-2 ml-6 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                        <Clock className="w-3 h-3" />
                        <span>Requires Organizer Approval Before Payment</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Discount Coupon Code Box */}
        {selectedEvent && effectivePrice > 0 && selectedFormConfig.enableCoupons !== false && (
          <div className="p-4 rounded-card bg-white border border-border-default space-y-2.5 shadow-subtle">
            <label className="text-xs font-bold text-content-primary flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-accent-primary" />
              <span>Discount Coupon Code</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={couponCodeInput}
                onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter coupon code (e.g. AWSSBG20)"
                disabled={Boolean(appliedCoupon)}
                className="flex-1 bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs font-mono font-bold uppercase text-content-primary"
              />
              {appliedCoupon ? (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponCodeInput("");
                    setCouponMsg(null);
                  }}
                  className="px-3.5 py-2 rounded-input bg-slate-200 hover:bg-slate-300 text-xs font-bold text-slate-800"
                >
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={couponLoading || !couponCodeInput.trim()}
                  className="px-4 py-2 rounded-input bg-[#161E2D] hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  {couponLoading ? "Checking..." : "Apply"}
                </button>
              )}
            </div>
            {couponMsg && (
              <p
                className={`text-[11px] font-semibold ${
                  couponMsg.type === "success" ? "text-emerald-700" : "text-semantic-danger"
                }`}
              >
                {couponMsg.text}
              </p>
            )}
          </div>
        )}

        {/* Live Payment Breakdown Card */}
        {selectedTier && (
          <div className="p-4 rounded-card bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              Order Summary
            </span>
            <div className="flex justify-between text-slate-700">
              <span>Ticket Price ({selectedTier.name})</span>
              <span className="font-bold">INR {formatInr(orderPricing.baseAmount)}</span>
            </div>
            {orderPricing.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Discount ({orderPricing.couponCode})</span>
                <span>- INR {formatInr(orderPricing.discountAmount)}</span>
              </div>
            )}
            {orderPricing.convenienceFee > 0 && (
              <div className="flex justify-between text-slate-700">
                <span>Convenience Fee</span>
                <span className="font-bold">INR {formatInr(orderPricing.convenienceFee)}</span>
              </div>
            )}
            {orderPricing.taxBreakdown.map((t, i) => (
              <div key={i} className="flex justify-between text-slate-500">
                <span>{t.label}</span>
                <span className="font-semibold">INR {formatInr(t.amount)}</span>
              </div>
            ))}
            <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-black text-slate-900">
              <span>Total Payable</span>
              <span>
                {orderPricing.totalAmount === 0
                  ? "Free (₹0.00)"
                  : `INR ${formatInr(orderPricing.totalAmount)}`}
              </span>
            </div>
          </div>
        )}

        {/* Agreement Checkbox */}
        {selectedFormConfig.requireRulesAgreement !== false && (
          <div className="pt-1">
            <RulesAgreementCheckbox
              checked={rulesAgreed}
              onCheckedChange={(checked) => {
                setRulesAgreed(checked);
                if (checked) setRulesError(false);
              }}
              hasError={rulesError}
            />
          </div>
        )}

        {/* Submit Button */}
        <div className="pt-2">
          <Button
            type="submit"
            size="lg"
            pill={false}
            withArrow={canBook}
            loading={isSubmitting}
            disabled={!canBook || isLoadingEvents}
            className={`w-full text-base font-extrabold ${
              !canBook ? "opacity-50 cursor-not-allowed" : ""
            }`}
          >
            {!selectedEvent?.isSalesActive
              ? "Registrations Paused"
              : isEnded
              ? "Registrations Ended"
              : isNotStarted
              ? "Registrations Open Soon"
              : selectedFormConfig.submitButtonText?.trim()
              ? selectedFormConfig.submitButtonText.trim()
              : selectedTier?.requiresApproval
              ? "Submit for Organizer Approval"
              : orderPricing.totalAmount === 0
              ? "Confirm Free RSVP Pass"
              : `Continue to Payment · ₹${formatInr(orderPricing.totalAmount)}`}
          </Button>
        </div>

        <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-content-muted">
          <Lock className="w-3.5 h-3.5 text-accent-primary" />
          <span>Your information is secure with 256-bit SSL encryption.</span>
        </div>
      </form>
    </main>
  );
}

export const BookingClient: React.FC<{ initialEvents: AwsEventItem[] }> = ({
  initialEvents,
}) => {
  return (
    <Suspense
      fallback={
        <main className="flex-1 flex items-center justify-center p-8">
          <Loader2 className="w-8 h-8 animate-spin text-accent-primary" />
        </main>
      }
    >
      <BookingPageContent initialEvents={initialEvents} />
    </Suspense>
  );
};
