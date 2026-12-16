"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Plus,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  PauseCircle,
  Star,
  Trash2,
  X,
  Loader2,
  MapPin,
  Edit3,
  Utensils,
  Layers,
  Bell,
} from "lucide-react";
import { Button } from "@/components/common/Button";
import { EventEditorModal } from "@/components/admin/EventEditorModal";
import { BannerUploadField } from "@/components/admin/BannerUploadField";
import { CouponsManager } from "@/components/admin/CouponsManager";
import { RemindersManager } from "@/components/admin/RemindersManager";
import { CardsGridSkeleton } from "@/components/admin/AdminSkeletons";
import type { AwsEventItem } from "@/lib/event-config";

export default function AdminEventsManagerPage() {
  const [events, setEvents] = useState<AwsEventItem[]>([]);
  const [source, setSource] = useState<string>("database");
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AwsEventItem | null>(null);
  const [reminderEventId, setReminderEventId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [newEvent, setNewEvent] = useState({
    title: "",
    eventSubheading: "",
    slug: "",
    subtitle: "",
    category: "Cloud Ignite",
    description: "",
    eventDate: "2027-02-14",
    eventTime: "10:00 AM Onwards",
    venueName: "LJIET Auditorium",
    venueLocation: "Ahmedabad",
    totalCapacity: 200,
    passName: "Builder Pass",
    price: 199,
    earlyBirdPrice: "",
    isFeatured: false,
    hasFoodOption: false,
    bannerImageUrl: "/assets/aws-banner.svg",
    salesStartAt: "",
    salesEndAt: "",
  });

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/events", { cache: "no-store" });
      const data = await res.json();
      if (data.events) {
        setEvents(data.events);
        setSource(data.source || "database");
      }
    } catch {
      setFeedback({ type: "error", text: "Failed to load events list." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newEvent,
          salesStartAt: newEvent.salesStartAt ? new Date(newEvent.salesStartAt).toISOString() : undefined,
          salesEndAt: newEvent.salesEndAt ? new Date(newEvent.salesEndAt).toISOString() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create event.");

      setFeedback({ type: "success", text: `Event "${data.event.title}" created and published!` });
      setShowCreateModal(false);
      setNewEvent({
        title: "",
        eventSubheading: "",
        slug: "",
        subtitle: "",
        category: "Cloud Ignite",
        description: "",
        eventDate: "2027-02-14",
        eventTime: "10:00 AM Onwards",
        venueName: "LJIET Auditorium",
        venueLocation: "Ahmedabad",
        totalCapacity: 200,
        passName: "Builder Pass",
        price: 199,
        earlyBirdPrice: "",
        isFeatured: false,
        hasFoodOption: false,
        bannerImageUrl: "/assets/aws-banner.svg",
        salesStartAt: "",
        salesEndAt: "",
      });
      fetchEvents();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleSales = async (ev: AwsEventItem) => {
    try {
      const res = await fetch("/api/admin/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ev.id, isSalesActive: !ev.isSalesActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setFeedback({
        type: "success",
        text: `Sales ${!ev.isSalesActive ? "opened" : "paused"} for "${ev.title}".`,
      });
      fetchEvents();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    }
  };

  const handleDeleteOrArchive = async (ev: AwsEventItem) => {
    const isAlreadyArchived = ev.status === "ARCHIVED";
    const promptMsg = isAlreadyArchived
      ? `"${ev.title}" is already archived. Permanently delete this event AND all of its registrations, passes, forms, and logs? This cannot be undone.`
      : `Delete or archive "${ev.title}"? Events with registrations will be archived safely first (click trash again on an archived event to permanently delete).`;

    if (!window.confirm(promptMsg)) {
      return;
    }

    try {
      const url = `/api/admin/events?id=${encodeURIComponent(ev.id)}${isAlreadyArchived ? "&force=true" : ""}`;
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete");
      setFeedback({
        type: "success",
        text: data.message || (data.archived ? `"${ev.title}" archived.` : `"${ev.title}" deleted.`),
      });
      await fetchEvents();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    }
  };

  const handleSeedCloudCraft = async () => {
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "seed_cloudcraft" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load CloudCraft Workshop.");
      setFeedback({
        type: "success",
        text: data.alreadyExists
          ? "CloudCraft – AWS Hands-On Workshop already exists in your database."
          : "CloudCraft – AWS Hands-On Workshop (20 Dec 2026) created and published!",
      });
      await fetchEvents();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-black font-display text-content-primary">
            Events Catalog Manager
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Single-organizer multi-event dashboard · Source:{" "}
            <strong className="text-accent-secondary uppercase">{source}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {source === "database" && !events.some((e) => e.slug === "cloudcraft-aws-hands-on-workshop") && (
            <button
              type="button"
              onClick={handleSeedCloudCraft}
              disabled={isSubmitting}
              className="px-3 py-2 rounded-input bg-white border border-accent-primary text-xs font-bold text-[#B45309] hover:bg-accent-primary-soft/50 transition-colors disabled:opacity-50"
            >
              Load CloudCraft Workshop
            </button>
          )}
          <button
            type="button"
            onClick={fetchEvents}
            className="p-2.5 rounded-input bg-white border border-border-default text-content-secondary hover:text-content-primary transition-colors"
            title="Refresh events"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-accent-primary" : ""}`} />
          </button>

          <Button
            onClick={() => setShowCreateModal(true)}
            size="sm"
            pill={false}
            icon={<Plus className="w-4 h-4" />}
          >
            Create Event
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-5 p-3.5 rounded-input border text-xs font-semibold ${
            feedback.type === "success"
              ? "bg-semantic-success-soft border-semantic-success/30 text-semantic-success"
              : "bg-semantic-danger-soft border-semantic-danger/30 text-semantic-danger"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading && events.length === 0 ? (
        <CardsGridSkeleton count={4} colsClass="grid-cols-1 md:grid-cols-2" />
      ) : events.length === 0 ? (
        <div className="bg-white border border-border-subtle rounded-card p-10 text-center shadow-subtle">
          <p className="text-sm font-bold text-content-primary">No events in database yet</p>
          <p className="text-xs text-content-muted mt-1 mb-4">
            Create your first AWS event to start accepting registrations and issuing passes.
          </p>
          <Button
            onClick={() => setShowCreateModal(true)}
            size="sm"
            pill={false}
            icon={<Plus className="w-4 h-4" />}
          >
            Create Event
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="bg-white border border-border-subtle rounded-card p-5 shadow-subtle flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-accent-primary-soft text-[#B45309] text-[10px] font-bold uppercase">
                      {ev.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        ev.status === "PUBLISHED"
                          ? "bg-semantic-success-soft text-semantic-success"
                          : "bg-bg-elevated text-content-muted"
                      }`}
                    >
                      {ev.status}
                    </span>
                    {ev.isFeatured && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#161E2D] text-white text-[10px] font-bold">
                        <Star className="w-2.5 h-2.5 text-[#FF9900]" />
                        Featured
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/events/${ev.slug}`}
                    target="_blank"
                    className="p-1.5 rounded-lg text-content-muted hover:text-content-primary hover:bg-bg-elevated"
                    title="View Public Event Page"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                </div>

                <h2 className="text-base font-extrabold text-content-primary">{ev.title}</h2>
                <p className="text-xs text-content-muted mt-0.5 line-clamp-2 whitespace-pre-line">{ev.subtitle || ev.description}</p>

                <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-content-secondary">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-accent-primary" />
                    {ev.formattedDate.short} · {ev.eventTime}
                  </span>
                  <span className="inline-flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-accent-secondary shrink-0 mt-0.5" />
                    <span className="whitespace-pre-line">{ev.venueName}</span>
                  </span>
                </div>

                <div className="mt-3 pt-3 border-t border-border-subtle flex flex-wrap items-center gap-2">
                  {ev.passTypes.map((pt) => (
                    <span
                      key={pt.id}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                        pt.isActive
                          ? "bg-bg-elevated text-content-primary"
                          : "bg-slate-100 text-content-muted line-through"
                      }`}
                    >
                      {pt.name}: {pt.effectivePrice === 0 ? "Free" : `₹${pt.effectivePrice}`} ({pt.soldCount}/{pt.capacity})
                    </span>
                  ))}
                  {ev.hasFoodOption && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                      <Utensils className="w-3 h-3" /> Food Enabled
                    </span>
                  )}
                  {ev.tracks && ev.tracks.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                      <Layers className="w-3 h-3" /> {ev.tracks.length} Track{ev.tracks.length > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleSales(ev)}
                  disabled={source !== "database"}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-input text-xs font-bold border transition-colors ${
                    ev.isSalesActive
                      ? "bg-semantic-success-soft border-semantic-success/30 text-semantic-success"
                      : "bg-semantic-warning-soft border-semantic-warning/30 text-semantic-warning"
                  } disabled:opacity-50`}
                >
                  {ev.isSalesActive ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Sales Open</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Sales Paused</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingEvent(ev)}
                    disabled={source !== "database"}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-input bg-accent-primary text-white text-xs font-bold hover:bg-accent-primary-hover disabled:opacity-40"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Passes &amp; Tracks</span>
                  </button>
                  <Link
                    href={`/booking?event=${encodeURIComponent(ev.slug)}`}
                    target="_blank"
                    className="px-3 py-1.5 rounded-input bg-bg-elevated text-xs font-semibold text-content-primary hover:bg-bg-soft"
                  >
                    Booking
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setReminderEventId(ev.id);
                      document.getElementById("event-reminders-panel")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-input bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100"
                    title="Send Event Reminder or New Event Broadcast"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Remind</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteOrArchive(ev)}
                    disabled={source !== "database"}
                    className="p-1.5 rounded-input text-semantic-danger hover:bg-semantic-danger-soft disabled:opacity-40"
                    title="Archive or Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Discount Coupons & Promo Codes Manager */}
      <CouponsManager events={events} />

      {/* One-Click Event Reminders & Past-Attendee Broadcasts */}
      <RemindersManager events={events} preselectedEventId={reminderEventId} />

      {/* Create Event Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white border border-border-default rounded-card-lg p-6 shadow-elevated max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-border-subtle">
              <h3 className="text-base font-black font-display text-content-primary">
                Create New AWS Event
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-content-muted hover:text-content-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-content-secondary mb-1">Event Title *</label>
                <input
                  type="text"
                  required
                  value={newEvent.title}
                  onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                  placeholder="e.g. AWS Serverless Bootcamp 2027"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                />
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">
                  Event Name Sub-Heading <span className="font-normal text-content-muted">(optional, lighter on pass)</span>
                </label>
                <input
                  type="text"
                  value={newEvent.eventSubheading}
                  onChange={(e) => setNewEvent({ ...newEvent, eventSubheading: e.target.value })}
                  placeholder="e.g. LJIET Chapter · Hands-On Edition"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">URL Slug (optional)</label>
                  <input
                    type="text"
                    value={newEvent.slug}
                    onChange={(e) => setNewEvent({ ...newEvent, slug: e.target.value })}
                    placeholder="aws-serverless-2027"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 font-mono text-content-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">Category *</label>
                  <input
                    type="text"
                    required
                    value={newEvent.category}
                    onChange={(e) => setNewEvent({ ...newEvent, category: e.target.value })}
                    placeholder="Cloud Ignite / Workshop"
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-content-secondary mb-1">
                  Subtitle / Short Pitch <span className="font-normal text-content-muted">(multi-line allowed)</span>
                </label>
                <textarea
                  rows={3}
                  value={newEvent.subtitle}
                  onChange={(e) => setNewEvent({ ...newEvent, subtitle: e.target.value })}
                  placeholder="Line 1: Hands-on AWS Lambda & API Gateway lab&#10;Line 2: Speaker details"
                  className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">Event Date *</label>
                  <input
                    type="date"
                    required
                    value={newEvent.eventDate}
                    onChange={(e) => setNewEvent({ ...newEvent, eventDate: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">Event Time *</label>
                  <input
                    type="text"
                    required
                    value={newEvent.eventTime}
                    onChange={(e) => setNewEvent({ ...newEvent, eventTime: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">
                    Venue Name * <span className="font-normal text-content-muted">(multi-line allowed)</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={newEvent.venueName}
                    onChange={(e) => setNewEvent({ ...newEvent, venueName: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={newEvent.venueLocation}
                    onChange={(e) => setNewEvent({ ...newEvent, venueLocation: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">Pass Name *</label>
                  <input
                    type="text"
                    required
                    value={newEvent.passName}
                    onChange={(e) => setNewEvent({ ...newEvent, passName: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">Price (INR, 0=Free)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newEvent.price}
                    onChange={(e) => setNewEvent({ ...newEvent, price: Number(e.target.value) })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">Capacity</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newEvent.totalCapacity}
                    onChange={(e) => setNewEvent({ ...newEvent, totalCapacity: Number(e.target.value) })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">Selling Starts At</label>
                  <input
                    type="datetime-local"
                    value={newEvent.salesStartAt}
                    onChange={(e) => setNewEvent({ ...newEvent, salesStartAt: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-content-secondary mb-1">Selling Ends At</label>
                  <input
                    type="datetime-local"
                    value={newEvent.salesEndAt}
                    onChange={(e) => setNewEvent({ ...newEvent, salesEndAt: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-default rounded-input px-3 py-2 text-content-primary"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newEvent.isFeatured}
                    onChange={(e) => setNewEvent({ ...newEvent, isFeatured: e.target.checked })}
                  />
                  <span className="font-semibold text-content-primary">Mark as Featured Event</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newEvent.hasFoodOption}
                    onChange={(e) => setNewEvent({ ...newEvent, hasFoodOption: e.target.checked })}
                  />
                  <span className="font-semibold text-content-primary">Include Food Option</span>
                </label>
              </div>

              <BannerUploadField
                value={newEvent.bannerImageUrl}
                onChange={(val) => setNewEvent({ ...newEvent, bannerImageUrl: val })}
                label="Event Banner Image"
                helperText="Upload a 16:9 event banner image (saved directly in database as Base64)."
              />

              <div className="pt-3 flex justify-end gap-2 border-t border-border-subtle">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={isSubmitting}>
                  Publish Event
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Pass / Multi-Track / Custom Form Event Editor Modal */}
      {editingEvent && (
        <EventEditorModal
          event={editingEvent}
          onClose={() => setEditingEvent(null)}
          onSaved={(msg) => {
            setEditingEvent(null);
            setFeedback({ type: "success", text: msg });
            fetchEvents();
          }}
        />
      )}
    </div>
  );
}
