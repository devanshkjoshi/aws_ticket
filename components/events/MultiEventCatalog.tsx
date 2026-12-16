"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Calendar, Clock, MapPin, Search, ArrowRight, Ticket, Users } from "lucide-react";
import type { AwsEventItem } from "@/lib/event-config";

interface MultiEventCatalogProps {
  events: AwsEventItem[];
}

export const MultiEventCatalog: React.FC<MultiEventCatalogProps> = ({ events }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    events.forEach((ev) => {
      const cat = ev.category || "AWS Event";
      counts.set(cat, (counts.get(cat) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      const matchesCat = selectedCategory === "ALL" || ev.category === selectedCategory;
      const matchesSearch =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        ev.subtitle.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.venueName.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [events, selectedCategory, searchQuery]);

  return (
    <div className="w-full space-y-6">
      {/* Search + Category Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              selectedCategory === "ALL"
                ? "bg-[#161E2D] text-white shadow-sm"
                : "bg-white border border-border-subtle text-content-secondary hover:border-border-default hover:text-content-primary"
            }`}
          >
            <span>All Events</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                selectedCategory === "ALL" ? "bg-white/15 text-white" : "bg-bg-elevated text-content-muted"
              }`}
            >
              {events.length}
            </span>
          </button>

          {categories.map((cat) => {
            const isActive = selectedCategory === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => setSelectedCategory(cat.name)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#161E2D] text-white shadow-sm"
                    : "bg-white border border-border-subtle text-content-secondary hover:border-border-default hover:text-content-primary"
                }`}
              >
                <span>{cat.name}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    isActive ? "bg-white/15 text-white" : "bg-bg-elevated text-content-muted"
                  }`}
                >
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-content-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search AWS events..."
            className="w-full bg-white border border-border-subtle rounded-full pl-9 pr-4 py-2 text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
          />
        </div>
      </div>

      {/* Events Grid */}
      {filteredEvents.length === 0 ? (
        <div className="bg-white border border-border-subtle rounded-card p-10 text-center text-sm text-content-muted">
          No matching AWS events found. Try clearing your filter or search query.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredEvents.map((ev) => {
            const isFree = ev.lowestPrice === 0;
            const activeOfferBadge = ev.passTypes.find((pt) => pt.activeOffer)?.activeOffer?.badge;
            const hasEarlyBird = ev.passTypes.some((pt) => pt.earlyBird?.isActive);
            const hasPromoBadge = activeOfferBadge || (hasEarlyBird ? "Early Bird" : null);
            const hasCustomBanner = Boolean(ev.bannerImageUrl && ev.bannerImageUrl !== "/assets/aws-banner.svg");

            return (
              <div
                key={ev.id}
                className="bg-white border border-border-subtle hover:border-accent-primary/60 rounded-card overflow-hidden shadow-subtle hover:shadow-elevated transition-all flex flex-col justify-between text-left"
              >
                {/* Top Card Header Strip or Custom Uploaded Banner */}
                <div>
                  {hasCustomBanner ? (
                    <div className="relative aspect-[16/9] w-full bg-[#161E2D] overflow-hidden border-b border-border-subtle">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ev.bannerImageUrl}
                        alt={ev.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-sm border border-white/20 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          {ev.category}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {ev.isFeatured && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FF9900] text-[#16191F] text-[10px] font-black uppercase">
                              Featured
                            </span>
                          )}
                          {hasPromoBadge && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/80 text-white text-[10px] font-bold uppercase">
                              {hasPromoBadge}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="aws-hero-band px-5 py-4 text-white flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        {ev.category}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {ev.isFeatured && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FF9900] text-[#16191F] text-[10px] font-black uppercase">
                            Featured
                          </span>
                        )}
                        {hasPromoBadge && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold uppercase">
                            {hasPromoBadge}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Card Body */}
                  <div className="p-5 space-y-3">
                    <div>
                      <h3 className="text-lg font-extrabold font-display text-content-primary leading-snug">
                        {ev.title}
                      </h3>
                      <p className="text-xs text-content-secondary mt-1 line-clamp-2 leading-relaxed whitespace-pre-line">
                        {ev.subtitle || ev.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-content-secondary">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-accent-primary shrink-0" />
                        <span className="truncate font-medium">{ev.formattedDate.short}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-accent-secondary shrink-0" />
                        <span className="truncate font-medium">{ev.eventTime}</span>
                      </div>
                      <div className="flex items-start gap-1.5 col-span-2">
                        <MapPin className="w-3.5 h-3.5 text-content-muted shrink-0 mt-0.5" />
                        <span className="whitespace-pre-line">
                          {ev.venueName}{ev.venueLocation ? `, ${ev.venueLocation}` : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer: Price + Actions */}
                <div className="px-5 py-3.5 bg-bg-secondary border-t border-border-subtle flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-content-muted block">
                      {ev.passTypes.length > 1 ? "Starts from" : "Pass Price"}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black font-display text-content-primary">
                        {isFree ? "Free RSVP" : `₹${ev.lowestPrice}`}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-content-muted">
                        <Users className="w-3 h-3" />
                        {ev.availablePasses} left
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/events/${ev.slug}`}
                      className="px-3.5 py-2 rounded-button bg-white border border-border-default text-xs font-semibold text-content-primary hover:bg-bg-elevated transition-colors"
                    >
                      Details
                    </Link>
                    {ev.isSalesActive ? (
                      <Link
                        href={`/booking?event=${encodeURIComponent(ev.slug)}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-bold transition-colors shadow-sm"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        <span>{isFree ? "RSVP" : "Book"}</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    ) : (
                      <span className="px-3 py-2 rounded-button bg-bg-elevated text-xs font-semibold text-content-muted">
                        Closed
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
