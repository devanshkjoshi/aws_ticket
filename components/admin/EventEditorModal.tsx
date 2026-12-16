"use client";

import React, { useState } from "react";
import {
  X,
  Plus,
  Trash2,
  Loader2,
  Save,
  Ticket,
  Layers,
  Sliders,
  HelpCircle,
  Utensils,
  ClipboardList,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { BannerUploadField } from "@/components/admin/BannerUploadField";
import {
  DEFAULT_BOOKING_FORM_CONFIG,
  parseBookingFormConfig,
  type AwsEventItem,
  type BookingFormConfig,
  type CustomFieldDefinition,
  type EventTrackItem,
  type ScheduleItem,
  type FaqItem,
  type InclusionItem,
  type TimedOfferItem,
} from "@/lib/event-config";

interface EditablePassTier {
  id?: string;
  name: string;
  description: string;
  price: number;
  earlyBirdPrice: string;
  earlyBirdSlots: number;
  earlyBirdStartsAt: string;
  earlyBirdDeadline: string;
  salesStartAt: string;
  salesEndAt: string;
  capacity: number;
  soldCount: number;
  isActive: boolean;
  requiresApproval: boolean;
}

interface EventEditorModalProps {
  event: AwsEventItem;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const toDatetimeLocal = (iso?: string | null): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const EventEditorModal: React.FC<EventEditorModalProps> = ({
  event,
  onClose,
  onSaved,
}) => {
  const [tab, setTab] = useState<"basics" | "form" | "passes" | "tracks" | "extras">("basics");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: event.title,
    eventSubheading: event.eventSubheading || event.ticketDesign?.eventSubheading || "",
    subtitle: event.subtitle,
    category: event.category,
    description: event.description,
    eventDate: event.eventDate,
    eventTime: event.eventTime,
    venueName: event.venueName,
    venueLocation: event.venueLocation,
    venueMapUrl: event.venueMapUrl,
    bannerImageUrl: event.bannerImageUrl || "/assets/aws-banner.svg",
    salesStartAt: toDatetimeLocal(event.salesStartAt),
    salesEndAt: toDatetimeLocal(event.salesEndAt),
    contactEmail: event.contactEmail || "",
    contactPhone: event.contactPhone || "",
    contactInstagram: event.contactInstagram || "",
    totalCapacity: event.totalCapacity,
    status: event.status,
    isSalesActive: event.isSalesActive,
    isFeatured: event.isFeatured,
    hasFoodOption: event.hasFoodOption,
    foodOptionsText: (event.foodOptions || ["Regular", "Jain"]).join(", "),
    collectGender: event.collectGender !== false,
    extraInfo: event.extraInfo || "",
    convenienceFee: event.convenienceFee || 0,
    taxRatePercent: event.taxRatePercent || 0,
    taxLabel: event.taxLabel || "GST",
    taxApplyOn: event.taxApplyOn || "TICKET_AND_FEE",
  });

  const [passTypes, setPassTypes] = useState<EditablePassTier[]>(() =>
    event.passTypes.map((pt) => ({
      id: pt.id,
      name: pt.name,
      description: pt.description || "",
      price: pt.price,
      earlyBirdPrice: pt.earlyBird?.enabled ? String(pt.earlyBird.price) : "",
      earlyBirdSlots: pt.earlyBird?.slots || 0,
      earlyBirdStartsAt: toDatetimeLocal(pt.earlyBird?.startsAt),
      earlyBirdDeadline: toDatetimeLocal(pt.earlyBird?.deadline),
      salesStartAt: toDatetimeLocal(pt.salesStartAt),
      salesEndAt: toDatetimeLocal(pt.salesEndAt),
      capacity: pt.capacity,
      soldCount: pt.soldCount,
      isActive: pt.isActive,
      requiresApproval: Boolean(pt.requiresApproval),
    }))
  );
  const [deletedPassIds, setDeletedPassIds] = useState<string[]>([]);
  const [offers, setOffers] = useState<TimedOfferItem[]>(() => event.offers || []);

  const [tracks, setTracks] = useState<EventTrackItem[]>(() => event.tracks || []);
  const [schedule, setSchedule] = useState<ScheduleItem[]>(() => event.schedule || []);
  const [customFields, setCustomFields] = useState<CustomFieldDefinition[]>(() => event.customFields || []);
  const [formConfig, setFormConfig] = useState<Omit<BookingFormConfig, "customFields">>(() => {
    const parsed = parseBookingFormConfig(event.formConfig || event.customFields, event.collectGender);
    return {
      formTitle: parsed.formTitle || "",
      formSubtitle: parsed.formSubtitle || "",
      submitButtonText: parsed.submitButtonText || "",
      enableCoupons: parsed.enableCoupons !== false,
      requireRulesAgreement: parsed.requireRulesAgreement !== false,
      standardFields: parsed.standardFields || DEFAULT_BOOKING_FORM_CONFIG.standardFields,
    };
  });
  const [inclusions, setInclusions] = useState<InclusionItem[]>(() => event.inclusions || []);
  const [faqs, setFaqs] = useState<FaqItem[]>(() => event.faqs || []);

  const addPassTier = () => {
    setPassTypes((prev) => [
      ...prev,
      {
        name: "",
        description: "",
        price: 199,
        earlyBirdPrice: "",
        earlyBirdSlots: 0,
        earlyBirdStartsAt: "",
        earlyBirdDeadline: "",
        salesStartAt: "",
        salesEndAt: "",
        capacity: 100,
        soldCount: 0,
        isActive: true,
        requiresApproval: false,
      },
    ]);
  };

  const addTimedOffer = () => {
    setOffers((prev) => [
      ...prev,
      {
        id: `offer_${Date.now().toString(36)}`,
        title: "Flash Offer",
        badge: "🔥 LIMITED OFFER",
        discountType: "PERCENT",
        discountValue: 20,
        startsAt: "",
        endsAt: "",
        isActive: true,
        passTypeId: null,
      },
    ]);
  };

  const removePassTier = (idx: number) => {
    const target = passTypes[idx];
    if (target?.id && /^[0-9a-f]{8}-/i.test(target.id)) {
      setDeletedPassIds((prev) => [...prev, target.id!]);
    }
    setPassTypes((prev) => prev.filter((_, i) => i !== idx));
  };

  const addTrack = () => {
    setTracks((prev) => [...prev, { name: "", badge: "Track", description: "" }]);
  };

  const addSession = () => {
    setSchedule((prev) => [
      ...prev,
      {
        time: "10:00 AM",
        title: "",
        desc: "",
        track: tracks[0]?.name || form.category || "Main Track",
        awsService: "AWS Cloud",
        level: "All Levels",
      },
    ]);
  };

  const addCustomField = () => {
    setCustomFields((prev) => [
      ...prev,
      {
        id: `field_${Date.now().toString(36)}`,
        label: "",
        type: "text",
        required: false,
        placeholder: "",
        options: [],
      },
    ]);
  };

  const moveCustomField = (idx: number, dir: -1 | 1) => {
    setCustomFields((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const updateStdField = (
    key: keyof BookingFormConfig["standardFields"],
    patch: Partial<BookingFormConfig["standardFields"]["fullName"]>
  ) => {
    setFormConfig((prev) => ({
      ...prev,
      standardFields: {
        ...prev.standardFields,
        [key]: { ...prev.standardFields[key], ...patch },
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.title.trim()) {
      setError("Event title is required.");
      return;
    }
    if (passTypes.length === 0) {
      setError("Please keep at least one pass type.");
      return;
    }

    const cleanFoodOptions = form.foodOptionsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      setIsSaving(true);
      const res = await fetch("/api/admin/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          id: event.id,
          title: form.title,
          eventSubheading: form.eventSubheading,
          subtitle: form.subtitle,
          category: form.category,
          description: form.description,
          eventDate: form.eventDate,
          eventTime: form.eventTime,
          venueName: form.venueName,
          venueLocation: form.venueLocation,
          venueMapUrl: form.venueMapUrl,
          bannerImageUrl: form.bannerImageUrl,
          salesStartAt: form.salesStartAt ? new Date(form.salesStartAt).toISOString() : undefined,
          salesEndAt: form.salesEndAt ? new Date(form.salesEndAt).toISOString() : undefined,
          contactEmail: form.contactEmail,
          contactPhone: form.contactPhone,
          contactInstagram: form.contactInstagram,
          totalCapacity: Number(form.totalCapacity),
          status: form.status,
          isSalesActive: form.isSalesActive,
          isFeatured: form.isFeatured,
          hasFoodOption: form.hasFoodOption,
          foodOptions: cleanFoodOptions.length > 0 ? cleanFoodOptions : ["Regular", "Jain"],
          collectGender: formConfig.standardFields.gender.enabled,
          extraInfo: form.extraInfo,
          convenienceFee: Number(form.convenienceFee || 0),
          taxRatePercent: Number(form.taxRatePercent || 0),
          taxLabel: form.taxLabel || "GST",
          taxApplyOn: form.taxApplyOn,
          formConfig: {
            ...formConfig,
            customFields: customFields.filter((f) => f.label.trim()),
          },
          customFields: customFields.filter((f) => f.label.trim()),
          tracks: tracks.filter((t) => t.name.trim()),
          offers: offers
            .filter((o) => o.title.trim())
            .map((o) => ({
              ...o,
              startsAt: o.startsAt ? new Date(o.startsAt).toISOString() : null,
              endsAt: o.endsAt ? new Date(o.endsAt).toISOString() : null,
            })),
          schedule: schedule.filter((s) => s.title.trim()),
          inclusions: inclusions.filter((inc) => inc.title.trim()),
          faqs: faqs.filter((f) => f.q.trim() && f.a.trim()),
          passTypes: passTypes.map((pt) => ({
            id: pt.id,
            name: pt.name || "Builder Pass",
            description: pt.description,
            price: Number(pt.price),
            earlyBirdPrice: pt.earlyBirdPrice,
            earlyBirdSlots: Number(pt.earlyBirdSlots || 0),
            earlyBirdStartsAt: pt.earlyBirdStartsAt ? new Date(pt.earlyBirdStartsAt).toISOString() : null,
            earlyBirdDeadline: pt.earlyBirdDeadline ? new Date(pt.earlyBirdDeadline).toISOString() : null,
            salesStartAt: pt.salesStartAt ? new Date(pt.salesStartAt).toISOString() : null,
            salesEndAt: pt.salesEndAt ? new Date(pt.salesEndAt).toISOString() : null,
            capacity: Number(pt.capacity || 100),
            isActive: pt.isActive,
            requiresApproval: pt.requiresApproval,
          })),
          deletePassTypeIds: deletedPassIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update event.");
      onSaved(`"${form.title}" updated and synced to database!`);
    } catch (err: any) {
      setError(err.message || "Update failed.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-3xl bg-white border border-border-default rounded-card-lg shadow-elevated max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-subtle bg-bg-elevated/40">
          <div>
            <h3 className="text-base font-black font-display text-content-primary">
              Edit Event: {event.title}
            </h3>
            <p className="text-[11px] text-content-muted">
              Configure pass tiers, tracks, food options, custom fields &amp; visibility
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-content-muted hover:text-content-primary hover:bg-bg-elevated"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-5 pt-3 border-b border-border-subtle overflow-x-auto bg-white">
          {[
            { id: "basics", label: "Basics & Banner", icon: Sliders },
            { id: "form", label: `Booking Form (${customFields.length})`, icon: ClipboardList },
            { id: "passes", label: `Pass Types (${passTypes.length})`, icon: Ticket },
            { id: "tracks", label: `Tracks & Schedule (${tracks.length})`, icon: Layers },
            { id: "extras", label: "Inclusions & FAQs", icon: HelpCircle },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as any)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? "border-accent-primary text-accent-primary"
                    : "border-transparent text-content-muted hover:text-content-primary"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-input bg-semantic-danger-soft border border-semantic-danger/30 text-semantic-danger text-xs font-semibold">
              {error}
            </div>
          )}

          {/* TAB 1: BASICS & FORM OPTIONS */}
          {tab === "basics" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Event Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs font-semibold text-content-primary"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Event Name Sub-Heading <span className="font-normal text-content-muted">(lighter line right below Event Name on pass)</span>
                  </label>
                  <input
                    type="text"
                    value={form.eventSubheading}
                    onChange={(e) => setForm({ ...form, eventSubheading: e.target.value })}
                    placeholder="e.g. AWS Student Builder Group · LJIET Edition"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Visibility Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs font-semibold text-content-primary"
                  >
                    <option value="PUBLISHED">PUBLISHED (Publicly Visible)</option>
                    <option value="DRAFT">DRAFT (Hidden)</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Subtitle <span className="font-normal text-content-muted">(supports Enter for multi-line on pass)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    placeholder="Line 1: Workshop tagline or edition&#10;Line 2: Speaker / Track details"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Full Description
                  </label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Event Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.eventDate}
                    onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Time
                  </label>
                  <input
                    type="text"
                    value={form.eventTime}
                    onChange={(e) => setForm({ ...form, eventTime: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Venue Name <span className="font-normal text-content-muted">(multi-line allowed)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={form.venueName}
                    onChange={(e) => setForm({ ...form, venueName: e.target.value })}
                    placeholder="Line 1: Architecture Auditorium&#10;Line 2: LJ University"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Location / City
                  </label>
                  <input
                    type="text"
                    value={form.venueLocation}
                    onChange={(e) => setForm({ ...form, venueLocation: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Google Maps Link (Venue URL)
                  </label>
                  <input
                    type="text"
                    value={form.venueMapUrl}
                    onChange={(e) => setForm({ ...form, venueMapUrl: e.target.value })}
                    placeholder="https://maps.google.com/..."
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div className="sm:col-span-2">
                  <BannerUploadField
                    value={form.bannerImageUrl}
                    onChange={(val) => setForm({ ...form, bannerImageUrl: val })}
                    label="Event Banner Image"
                    helperText="Displayed on the Events Catalog cards and event detail hero."
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Registration Opens At
                  </label>
                  <input
                    type="datetime-local"
                    value={form.salesStartAt}
                    onChange={(e) => setForm({ ...form, salesStartAt: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Registration Closes At
                  </label>
                  <input
                    type="datetime-local"
                    value={form.salesEndAt}
                    onChange={(e) => setForm({ ...form, salesEndAt: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Event Support Email
                  </label>
                  <input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                    placeholder="aws.sbg.ljiet@gmail.com"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Event Support Phone / Handle
                  </label>
                  <input
                    type="text"
                    value={form.contactPhone}
                    onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                    placeholder="+91 ..."
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-content-secondary block mb-1">
                    Total Event Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.totalCapacity}
                    onChange={(e) => setForm({ ...form, totalCapacity: Number(e.target.value) })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-4">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isSalesActive}
                      onChange={(e) => setForm({ ...form, isSalesActive: e.target.checked })}
                      className="rounded accent-accent-primary"
                    />
                    <span>Sales Active</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isFeatured}
                      onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                      className="rounded accent-accent-primary"
                    />
                    <span>Featured on Home</span>
                  </label>
                </div>
              </div>

              {/* Tax & Convenience Fee Settings */}
              <div className="p-4 rounded-card bg-sky-50/50 border border-sky-200/80 space-y-3">
                <div>
                  <h4 className="text-xs font-extrabold text-content-primary">
                    Tax &amp; Convenience Fee Configuration
                  </h4>
                  <p className="text-[11px] text-content-muted">
                    Set tax % (e.g. 18% GST splits into 9% SGST + 9% CGST) and optional platform/convenience fee per ticket.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                      Convenience Fee (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={form.convenienceFee}
                      onChange={(e) => setForm({ ...form, convenienceFee: Number(e.target.value) })}
                      className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                      Tax Rate (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.01"
                      value={form.taxRatePercent}
                      onChange={(e) => setForm({ ...form, taxRatePercent: Number(e.target.value) })}
                      className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                      Tax Label
                    </label>
                    <input
                      type="text"
                      value={form.taxLabel}
                      onChange={(e) => setForm({ ...form, taxLabel: e.target.value })}
                      placeholder="GST"
                      className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                      Apply Tax On
                    </label>
                    <select
                      value={form.taxApplyOn}
                      onChange={(e) => setForm({ ...form, taxApplyOn: e.target.value })}
                      className="w-full bg-white border border-border-default rounded-input px-2 py-1.5 text-xs font-semibold"
                    >
                      <option value="TICKET_AND_FEE">Ticket + Fee</option>
                      <option value="FEE_ONLY">Convenience Fee Only</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CUSTOMIZABLE BOOKING FORM BUILDER */}
          {tab === "form" && (
            <div className="space-y-4">
              {/* Form Header & Behavior */}
              <div className="p-4 rounded-card bg-bg-elevated/60 border border-border-subtle space-y-3">
                <div>
                  <h4 className="text-xs font-extrabold text-content-primary">
                    Booking Form Header, Copy &amp; Options
                  </h4>
                  <p className="text-[11px] text-content-muted">
                    Customize the heading, submit button wording, coupon box visibility, and instructions attendees see on /booking.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                      Custom Form Title
                    </label>
                    <input
                      type="text"
                      value={formConfig.formTitle || ""}
                      onChange={(e) => setFormConfig({ ...formConfig, formTitle: e.target.value })}
                      placeholder="Register for AWS Events"
                      className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                      Custom Subtitle
                    </label>
                    <input
                      type="text"
                      value={formConfig.formSubtitle || ""}
                      onChange={(e) => setFormConfig({ ...formConfig, formSubtitle: e.target.value })}
                      placeholder="Fill out the form to get your QR pass"
                      className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                      Submit Button Label
                    </label>
                    <input
                      type="text"
                      value={formConfig.submitButtonText || ""}
                      onChange={(e) => setFormConfig({ ...formConfig, submitButtonText: e.target.value })}
                      placeholder="Auto (e.g. Continue to Payment)"
                      className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formConfig.enableCoupons !== false}
                      onChange={(e) => setFormConfig({ ...formConfig, enableCoupons: e.target.checked })}
                      className="rounded accent-accent-primary"
                    />
                    <span>Show Discount Coupon Box</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formConfig.requireRulesAgreement !== false}
                      onChange={(e) => setFormConfig({ ...formConfig, requireRulesAgreement: e.target.checked })}
                      className="rounded accent-accent-primary"
                    />
                    <span>Require Rules &amp; Terms Checkbox</span>
                  </label>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                    Important Event Notes Banner (shown inside booking form)
                  </label>
                  <textarea
                    rows={2}
                    value={form.extraInfo}
                    onChange={(e) => setForm({ ...form, extraInfo: e.target.value })}
                    placeholder="e.g., Bring your own laptop & charger. Lunch will be served at 1:00 PM."
                    className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                  />
                </div>
              </div>

              {/* Standard Attendee Fields Toggle & Label Customizer */}
              <div className="p-4 rounded-card border border-border-subtle space-y-3">
                <div>
                  <h4 className="text-xs font-extrabold text-content-primary">
                    Standard Attendee Fields
                  </h4>
                  <p className="text-[11px] text-content-muted">
                    Toggle which standard fields are shown, whether they are required, and customize their labels or placeholders.
                  </p>
                </div>

                <div className="space-y-2">
                  {(
                    [
                      { key: "fullName", title: "Full Name", locked: true },
                      { key: "email", title: "Email Address", locked: true },
                      { key: "gender", title: "Gender", locked: false, noPlaceholder: true },
                      { key: "department", title: "Department / Organization", locked: false, hasMode: true },
                      { key: "enrollmentId", title: "Enrollment / Roll No. / ID", locked: false },
                      { key: "mobileNumber", title: "Mobile / WhatsApp Number", locked: false },
                    ] as Array<{
                      key: keyof BookingFormConfig["standardFields"];
                      title: string;
                      locked: boolean;
                      noPlaceholder?: boolean;
                      hasMode?: boolean;
                    }>
                  ).map((item) => {
                    const cfg = formConfig.standardFields[item.key];
                    return (
                      <div
                        key={item.key}
                        className={`p-2.5 rounded-input border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${
                          cfg.enabled ? "bg-white border-border-default" : "bg-slate-50 border-border-subtle opacity-70"
                        }`}
                      >
                        <div className="sm:col-span-3 flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={item.locked}
                            checked={cfg.enabled}
                            onChange={(e) => updateStdField(item.key, { enabled: e.target.checked })}
                            className="rounded accent-accent-primary"
                          />
                          <div>
                            <span className="text-xs font-bold text-content-primary block">{item.title}</span>
                            <span className="text-[10px] text-content-muted">
                              {item.locked ? "Always Required" : cfg.enabled ? "Visible" : "Hidden"}
                            </span>
                          </div>
                        </div>

                        <input
                          type="text"
                          disabled={!cfg.enabled}
                          value={cfg.label}
                          onChange={(e) => updateStdField(item.key, { label: e.target.value })}
                          placeholder="Field Label"
                          className="sm:col-span-3 bg-bg-elevated/60 border border-border-default rounded-input px-2.5 py-1.5 text-xs font-medium"
                        />

                        {item.noPlaceholder ? (
                          <div className="sm:col-span-4 text-[11px] text-content-muted px-2">
                            Options: Male, Female, Other
                          </div>
                        ) : (
                          <input
                            type="text"
                            disabled={!cfg.enabled}
                            value={cfg.placeholder || ""}
                            onChange={(e) => updateStdField(item.key, { placeholder: e.target.value })}
                            placeholder="Placeholder hint"
                            className="sm:col-span-4 bg-bg-elevated/60 border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                          />
                        )}

                        <div className="sm:col-span-2 flex items-center justify-end gap-2">
                          {item.hasMode && cfg.enabled && (
                            <select
                              value={cfg.mode || "branch_dropdown"}
                              onChange={(e) =>
                                updateStdField(item.key, {
                                  mode: e.target.value === "text" ? "text" : "branch_dropdown",
                                })
                              }
                              className="bg-bg-elevated border border-border-default rounded px-1.5 py-1 text-[10px] font-semibold"
                              title="Input type"
                            >
                              <option value="branch_dropdown">Branches List</option>
                              <option value="text">Free Text</option>
                            </select>
                          )}
                          <label className="inline-flex items-center gap-1 text-[11px] font-semibold">
                            <input
                              type="checkbox"
                              disabled={item.locked || !cfg.enabled}
                              checked={cfg.required}
                              onChange={(e) => updateStdField(item.key, { required: e.target.checked })}
                            />
                            Req
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Food Preference Options */}
              <div className="p-4 rounded-card bg-bg-elevated/60 border border-border-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-content-primary flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-accent-primary" />
                    Food / Meal Option
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.hasFoodOption}
                      onChange={(e) => setForm({ ...form, hasFoodOption: e.target.checked })}
                      className="rounded accent-accent-primary"
                    />
                    <span>Collect Food Preference</span>
                  </label>
                </div>
                {form.hasFoodOption && (
                  <div>
                    <label className="text-[11px] font-semibold text-content-secondary block mb-1">
                      Food Choices (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={form.foodOptionsText}
                      onChange={(e) => setForm({ ...form, foodOptionsText: e.target.value })}
                      placeholder="Regular, Jain, Vegan"
                      className="w-full bg-white border border-border-default rounded-input px-3 py-2 text-xs text-content-primary"
                    />
                  </div>
                )}
              </div>

              {/* Custom Registration Fields Builder */}
              <div className="p-4 rounded-card border border-border-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold text-content-primary">
                      Custom Questions ({customFields.length})
                    </h4>
                    <p className="text-[11px] text-content-muted">
                      Add extra event questions (T-Shirt Size, Laptop Available, GitHub/LinkedIn, Diet notes, Date, Choice cards).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCustomField}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-input bg-accent-primary text-white text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Question
                  </button>
                </div>

                {customFields.length === 0 ? (
                  <p className="text-[11px] text-content-muted italic py-2">
                    No custom questions added yet. Click &quot;Add Question&quot; above to add custom inputs to the booking form.
                  </p>
                ) : (
                  customFields.map((cf, idx) => (
                    <div
                      key={cf.id}
                      className="p-3 rounded-input bg-bg-elevated/60 border border-border-subtle space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Question label (e.g. T-Shirt Size)"
                          value={cf.label}
                          onChange={(e) =>
                            setCustomFields((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                            )
                          }
                          className="sm:col-span-4 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                        />
                        <select
                          value={cf.type}
                          onChange={(e) =>
                            setCustomFields((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, type: e.target.value as any } : x))
                            )
                          }
                          className="sm:col-span-3 bg-white border border-border-default rounded-input px-2 py-1.5 text-xs"
                        >
                          <option value="text">Short Text</option>
                          <option value="textarea">Long Text</option>
                          <option value="number">Number</option>
                          <option value="email">Email Address</option>
                          <option value="url">Website / Profile URL</option>
                          <option value="date">Date</option>
                          <option value="select">Dropdown List</option>
                          <option value="radio">Option Cards (Radio)</option>
                          <option value="checkbox">Yes / No Checkbox</option>
                        </select>
                        <input
                          type="text"
                          placeholder={
                            cf.type === "select" || cf.type === "radio"
                              ? "Options: S, M, L, XL"
                              : cf.type === "checkbox"
                              ? "Optional hint"
                              : "Placeholder hint"
                          }
                          value={
                            cf.type === "select" || cf.type === "radio"
                              ? (cf.options || []).join(", ")
                              : cf.placeholder || ""
                          }
                          onChange={(e) =>
                            setCustomFields((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? cf.type === "select" || cf.type === "radio"
                                    ? {
                                        ...x,
                                        options: e.target.value
                                          .split(",")
                                          .map((o) => o.trim())
                                          .filter(Boolean),
                                      }
                                    : { ...x, placeholder: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="sm:col-span-3 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                        />
                        <div className="sm:col-span-2 flex items-center justify-end gap-1">
                          <label className="flex items-center gap-1 text-[10px] font-semibold mr-1">
                            <input
                              type="checkbox"
                              checked={Boolean(cf.required)}
                              onChange={(e) =>
                                setCustomFields((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, required: e.target.checked } : x))
                                )
                              }
                            />
                            Req
                          </label>
                          <button
                            type="button"
                            onClick={() => moveCustomField(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-content-muted hover:text-content-primary disabled:opacity-30"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCustomField(idx, 1)}
                            disabled={idx === customFields.length - 1}
                            className="p-1 text-content-muted hover:text-content-primary disabled:opacity-30"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCustomFields((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-semantic-danger hover:bg-semantic-danger-soft rounded"
                            title="Remove Field"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 2: MULTIPLE PASS TYPES */}
          {tab === "passes" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-extrabold text-content-primary">
                    Pass Tiers ({passTypes.length})
                  </h4>
                  <p className="text-[11px] text-content-muted">
                    Add multiple pass types per event (e.g. Student Pass, VIP Architect, Free RSVP)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addPassTier}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-input bg-accent-primary text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Pass Type
                </button>
              </div>

              {passTypes.map((pt, idx) => (
                <div
                  key={pt.id || idx}
                  className="p-4 rounded-card border border-border-default bg-bg-elevated/40 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-content-primary">
                      Tier #{idx + 1} · Sold: {pt.soldCount}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pt.requiresApproval}
                          onChange={(e) =>
                            setPassTypes((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, requiresApproval: e.target.checked } : x))
                            )
                          }
                        />
                        Requires Organizer Approval
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={pt.isActive}
                          onChange={(e) =>
                            setPassTypes((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, isActive: e.target.checked } : x))
                            )
                          }
                        />
                        Active
                      </label>
                      {passTypes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePassTier(idx)}
                          className="p-1 text-semantic-danger hover:bg-semantic-danger-soft rounded"
                          title="Remove Pass Tier"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Pass Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={pt.name}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Regular Price (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={pt.price}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, price: Number(e.target.value) } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Capacity
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={pt.capacity}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, capacity: Number(e.target.value) } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Early Bird ₹ (optional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="Blank = none"
                        value={pt.earlyBirdPrice}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, earlyBirdPrice: e.target.value } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Early Bird Slots
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={pt.earlyBirdSlots}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, earlyBirdSlots: Number(e.target.value) } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Description
                      </label>
                      <input
                        type="text"
                        value={pt.description}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Tier Sales Start (optional)
                      </label>
                      <input
                        type="datetime-local"
                        value={pt.salesStartAt}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, salesStartAt: e.target.value } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Tier Sales End (optional)
                      </label>
                      <input
                        type="datetime-local"
                        value={pt.salesEndAt}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, salesEndAt: e.target.value } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Early Bird Starts At
                      </label>
                      <input
                        type="datetime-local"
                        value={pt.earlyBirdStartsAt}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, earlyBirdStartsAt: e.target.value } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-content-muted uppercase block mb-1">
                        Early Bird Ends At
                      </label>
                      <input
                        type="datetime-local"
                        value={pt.earlyBirdDeadline}
                        onChange={(e) =>
                          setPassTypes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, earlyBirdDeadline: e.target.value } : x))
                          )
                        }
                        className="w-full bg-white border border-border-default rounded-input px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}

              {/* Scheduled Time-Based Offers */}
              <div className="mt-5 p-4 rounded-card border border-amber-200 bg-amber-50/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold text-content-primary">
                      Scheduled Time-Based Offers ({offers.length})
                    </h4>
                    <p className="text-[11px] text-content-muted">
                      Run multiple time-scheduled offers automatically (e.g. Super Early Bird, Weekend Flash Deal, Last-Minute Offer).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addTimedOffer}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-input bg-[#161E2D] text-white text-xs font-bold shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#FF9900]" /> Add Timed Offer
                  </button>
                </div>

                {offers.length === 0 ? (
                  <p className="text-[11px] text-content-muted italic">
                    No scheduled offers configured yet.
                  </p>
                ) : (
                  offers.map((offer, oIdx) => (
                    <div
                      key={offer.id || oIdx}
                      className="p-3 rounded-input bg-white border border-border-default space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Offer Name (e.g. Flash Sale)"
                          value={offer.title}
                          onChange={(e) =>
                            setOffers((prev) =>
                              prev.map((x, i) => (i === oIdx ? { ...x, title: e.target.value } : x))
                            )
                          }
                          className="sm:col-span-3 bg-bg-elevated/60 border border-border-default rounded-input px-2.5 py-1.5 text-xs font-bold"
                        />
                        <input
                          type="text"
                          placeholder="Badge (e.g. 🔥 FLASH 25% OFF)"
                          value={offer.badge || ""}
                          onChange={(e) =>
                            setOffers((prev) =>
                              prev.map((x, i) => (i === oIdx ? { ...x, badge: e.target.value } : x))
                            )
                          }
                          className="sm:col-span-3 bg-bg-elevated/60 border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                        />
                        <select
                          value={offer.discountType}
                          onChange={(e) =>
                            setOffers((prev) =>
                              prev.map((x, i) =>
                                i === oIdx ? { ...x, discountType: e.target.value as any } : x
                              )
                            )
                          }
                          className="sm:col-span-2 bg-bg-elevated/60 border border-border-default rounded-input px-2 py-1.5 text-xs font-semibold"
                        >
                          <option value="PERCENT">% Off</option>
                          <option value="FLAT">Flat ₹ Off</option>
                          <option value="FIXED_PRICE">Special Price ₹</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          placeholder="Value"
                          value={offer.discountValue}
                          onChange={(e) =>
                            setOffers((prev) =>
                              prev.map((x, i) =>
                                i === oIdx ? { ...x, discountValue: Number(e.target.value) } : x
                              )
                            )
                          }
                          className="sm:col-span-2 bg-bg-elevated/60 border border-border-default rounded-input px-2.5 py-1.5 text-xs font-bold"
                        />
                        <div className="sm:col-span-2 flex items-center justify-end gap-2">
                          <label className="flex items-center gap-1 text-[10px] font-semibold">
                            <input
                              type="checkbox"
                              checked={offer.isActive !== false}
                              onChange={(e) =>
                                setOffers((prev) =>
                                  prev.map((x, i) =>
                                    i === oIdx ? { ...x, isActive: e.target.checked } : x
                                  )
                                )
                              }
                            />
                            On
                          </label>
                          <button
                            type="button"
                            onClick={() => setOffers((prev) => prev.filter((_, i) => i !== oIdx))}
                            className="p-1 text-semantic-danger hover:bg-semantic-danger-soft rounded"
                            title="Delete Offer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] text-content-muted block mb-0.5">Offer Starts At</label>
                          <input
                            type="datetime-local"
                            value={toDatetimeLocal(offer.startsAt)}
                            onChange={(e) =>
                              setOffers((prev) =>
                                prev.map((x, i) => (i === oIdx ? { ...x, startsAt: e.target.value } : x))
                              )
                            }
                            className="w-full bg-bg-elevated/60 border border-border-default rounded-input px-2 py-1 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-content-muted block mb-0.5">Offer Ends At</label>
                          <input
                            type="datetime-local"
                            value={toDatetimeLocal(offer.endsAt)}
                            onChange={(e) =>
                              setOffers((prev) =>
                                prev.map((x, i) => (i === oIdx ? { ...x, endsAt: e.target.value } : x))
                              )
                            }
                            className="w-full bg-bg-elevated/60 border border-border-default rounded-input px-2 py-1 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-content-muted block mb-0.5">Applies To Tier</label>
                          <select
                            value={offer.passTypeId || ""}
                            onChange={(e) =>
                              setOffers((prev) =>
                                prev.map((x, i) =>
                                  i === oIdx ? { ...x, passTypeId: e.target.value || null } : x
                                )
                              )
                            }
                            className="w-full bg-bg-elevated/60 border border-border-default rounded-input px-2 py-1 text-xs"
                          >
                            <option value="">All Paid Pass Tiers</option>
                            {passTypes
                              .filter((t) => t.id)
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name || "Pass Tier"}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: MULTIPLE TRACKS & SCHEDULE */}
          {tab === "tracks" && (
            <div className="space-y-5">
              {/* Tracks list */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold text-content-primary">
                      Event Tracks ({tracks.length})
                    </h4>
                    <p className="text-[11px] text-content-muted">
                      Define multiple tracks attendees can attend or choose during booking
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addTrack}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-input bg-accent-primary text-white text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Track
                  </button>
                </div>

                {tracks.map((tr, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-input bg-bg-elevated/50 border border-border-subtle items-center"
                  >
                    <input
                      type="text"
                      placeholder="Track Name (e.g. GenAI & Bedrock)"
                      value={tr.name}
                      onChange={(e) =>
                        setTracks((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="sm:col-span-3 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                    />
                    <input
                      type="text"
                      placeholder="Badge (e.g. AI Track)"
                      value={tr.badge || ""}
                      onChange={(e) =>
                        setTracks((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, badge: e.target.value } : x))
                        )
                      }
                      className="sm:col-span-2 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Track Fee ₹ (opt)"
                      value={tr.price !== undefined && tr.price !== null ? tr.price : ""}
                      onChange={(e) =>
                        setTracks((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, price: e.target.value === "" ? null : Number(e.target.value) }
                              : x
                          )
                        )
                      }
                      className="sm:col-span-2 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-bold"
                    />
                    <input
                      type="text"
                      placeholder="Short track description"
                      value={tr.description || ""}
                      onChange={(e) =>
                        setTracks((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                        )
                      }
                      className="sm:col-span-4 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setTracks((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 p-1 text-semantic-danger hover:bg-semantic-danger-soft rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Sessions list */}
              <div className="space-y-3 pt-4 border-t border-border-subtle">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold text-content-primary">
                      Track Sessions &amp; Schedule ({schedule.length})
                    </h4>
                    <p className="text-[11px] text-content-muted">
                      Sessions grouped by track on the event details page
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addSession}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-input bg-accent-secondary text-white text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Session
                  </button>
                </div>

                {schedule.map((s, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-card border border-border-subtle bg-bg-elevated/30 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        placeholder="Time (e.g. 10:30 AM)"
                        value={s.time}
                        onChange={(e) =>
                          setSchedule((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, time: e.target.value } : x))
                          )
                        }
                        className="sm:col-span-3 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Session Title *"
                        value={s.title}
                        onChange={(e) =>
                          setSchedule((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                          )
                        }
                        className="sm:col-span-5 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                      />
                      <input
                        type="text"
                        placeholder="Track Name"
                        value={s.track || ""}
                        onChange={(e) =>
                          setSchedule((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, track: e.target.value } : x))
                          )
                        }
                        className="sm:col-span-3 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setSchedule((prev) => prev.filter((_, i) => i !== idx))}
                        className="sm:col-span-1 p-1 text-semantic-danger hover:bg-semantic-danger-soft rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="AWS Services (e.g. Lambda · DynamoDB)"
                        value={s.awsService || ""}
                        onChange={(e) =>
                          setSchedule((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, awsService: e.target.value } : x))
                          )
                        }
                        className="bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Short Description"
                        value={s.desc || ""}
                        onChange={(e) =>
                          setSchedule((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, desc: e.target.value } : x))
                          )
                        }
                        className="bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: INCLUSIONS & FAQS */}
          {tab === "extras" && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-content-primary">
                    Pass Inclusions ({inclusions.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setInclusions((prev) => [...prev, { title: "", subtitle: "", icon: "Cloud" }])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-input bg-accent-primary-soft text-[#B45309] text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Inclusion
                  </button>
                </div>
                {inclusions.map((inc, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Title"
                      value={inc.title}
                      onChange={(e) =>
                        setInclusions((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                        )
                      }
                      className="col-span-5 bg-bg-elevated border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                    />
                    <input
                      type="text"
                      placeholder="Subtitle"
                      value={inc.subtitle || ""}
                      onChange={(e) =>
                        setInclusions((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, subtitle: e.target.value } : x))
                        )
                      }
                      className="col-span-6 bg-bg-elevated border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setInclusions((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 p-1 text-semantic-danger hover:bg-semantic-danger-soft rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 pt-4 border-t border-border-subtle">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-content-primary">
                    Event FAQs ({faqs.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setFaqs((prev) => [...prev, { q: "", a: "" }])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-input bg-accent-primary-soft text-[#B45309] text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add FAQ
                  </button>
                </div>
                {faqs.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-input bg-bg-elevated/40 border border-border-subtle space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Question"
                        value={f.q}
                        onChange={(e) =>
                          setFaqs((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, q: e.target.value } : x))
                          )
                        }
                        className="flex-1 bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-semantic-danger hover:bg-semantic-danger-soft rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Answer"
                      value={f.a}
                      onChange={(e) =>
                        setFaqs((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, a: e.target.value } : x))
                        )
                      }
                      className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-border-subtle flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-input border border-border-default text-xs font-semibold text-content-secondary hover:bg-bg-elevated"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-input bg-accent-primary hover:bg-accent-primary-hover text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save All Event Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
