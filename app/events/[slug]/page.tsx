import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Calendar,
  Clock,
  MapPin,
  Cloud,
  Utensils,
  Terminal,
  Cpu,
  ChevronLeft,
  ExternalLink,
  Ticket,
  ArrowRight,
} from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";
import { Countdown } from "@/components/common/Countdown";
import { FaqAccordion } from "@/components/faq/FaqAccordion";
import { getEventBySlugOrId, getEventConfig } from "@/lib/event-config";

export const revalidate = 120;

function getInclusionIcon(item: any) {
  const name = typeof item === "string" ? item : item.title || item.name || "";
  const t = name.toLowerCase();
  if (t.includes("keynote") || t.includes("cloud") || t.includes("aws")) {
    return <Cloud className="w-4 h-4 text-accent-primary mb-1.5" />;
  }
  if (t.includes("food") || t.includes("meal") || t.includes("lunch") || t.includes("refresh")) {
    return <Utensils className="w-4 h-4 text-semantic-warning mb-1.5" />;
  }
  if (t.includes("lab") || t.includes("build") || t.includes("quiz") || t.includes("workshop")) {
    return <Terminal className="w-4 h-4 text-accent-secondary mb-1.5" />;
  }
  return <Cpu className="w-4 h-4 text-accent-blue mb-1.5" />;
}

export default async function SingleEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [event, globalConfig] = await Promise.all([
    getEventBySlugOrId(slug),
    getEventConfig(),
  ]);

  if (!event) {
    notFound();
  }

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 w-full">
        {/* Back Link */}
        <div className="flex items-center gap-2 mb-6">
          <Link
            href="/"
            className="p-2 -ml-2 rounded-full text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <span className="text-xs font-semibold text-accent-secondary block">
              {event.category} · LJIET Chapter
            </span>
            <h1 className="text-lg sm:text-xl font-black font-display text-content-primary">
              Event Details &amp; Pass Tiers
            </h1>
          </div>
        </div>

        {/* Hero Squid Ink Card */}
        <div className="aws-hero-band rounded-card-lg overflow-hidden text-white mb-6 shadow-elevated">
          {event.bannerImageUrl && event.bannerImageUrl !== "/assets/aws-banner.svg" && (
            <div className="relative w-full aspect-[16/9] max-h-[340px] bg-slate-900 overflow-hidden border-b border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.bannerImageUrl}
                alt={event.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold uppercase tracking-wider text-[#FF9900]">
              {event.category}
            </span>
            {event.isFeatured && (
              <span className="px-2.5 py-1 rounded-full bg-[#FF9900] text-[#16191F] text-[10px] font-black uppercase">
                Featured Event
              </span>
            )}
          </div>

          <div>
            <h2 className="text-2xl sm:text-4xl font-black font-display text-white leading-tight">
              {event.title}
            </h2>
            {event.eventSubheading && (
              <p className="text-sm sm:text-base font-normal text-slate-300/90 mt-1 whitespace-pre-line">
                {event.eventSubheading}
              </p>
            )}
            <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-2xl leading-relaxed whitespace-pre-line">
              {event.description || event.subtitle}
            </p>
          </div>

          <Countdown targetDate={event.countdownTarget} variant="dark" />
          </div>
        </div>

        {/* Extra Event Information / Important Notes */}
        {(event.extraInfo || event.hasFoodOption) && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-card p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 block">
                Event Notes &amp; Facilities
              </span>
              <p className="text-xs text-slate-700 leading-relaxed">
                {event.extraInfo || "Meal / refreshment preference can be chosen during registration."}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                event.hasFoodOption
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                  : "bg-slate-100 text-slate-700 border border-slate-200"
              }`}
            >
              {event.hasFoodOption
                ? `Food Included (${event.foodOptions.join(" / ")})`
                : "No Food Option"}
            </span>
          </div>
        )}

        {/* Logistics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
          <div className="bg-white border border-border-subtle rounded-card p-4 flex items-start gap-3 shadow-subtle">
            <div className="p-2 rounded-input bg-accent-primary-soft text-[#B45309]">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] text-content-muted uppercase font-semibold">Date</span>
              <p className="text-sm font-bold text-content-primary">{event.formattedDate.full}</p>
            </div>
          </div>

          <div className="bg-white border border-border-subtle rounded-card p-4 flex items-start gap-3 shadow-subtle">
            <div className="p-2 rounded-input bg-accent-secondary-soft text-accent-secondary">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] text-content-muted uppercase font-semibold">Time</span>
              <p className="text-sm font-bold text-content-primary">{event.eventTime}</p>
            </div>
          </div>

          <div className="bg-white border border-border-subtle rounded-card p-4 flex items-start gap-3 shadow-subtle">
            <div className="p-2 rounded-input bg-bg-elevated text-content-primary">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="flex-1">
              <span className="text-[11px] text-content-muted uppercase font-semibold">Venue</span>
              <p className="text-sm font-bold text-content-primary whitespace-pre-line">
                {event.venueName}
              </p>
              {event.venueLocation && (
                <p className="text-xs text-content-secondary mt-0.5 whitespace-pre-line">
                  {event.venueLocation}
                </p>
              )}
              {event.venueMapUrl && (
                <a
                  href={event.venueMapUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-accent-secondary hover:underline font-semibold mt-1"
                >
                  <span>View on Map</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Pass Tiers Selection */}
        <section className="mb-10">
          <h3 className="text-sm font-bold uppercase tracking-wider text-content-secondary mb-3">
            Available Pass Tiers
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {event.passTypes.map((tier) => {
              const isFree = tier.effectivePrice === 0;
              const isSoldOut = tier.remaining <= 0 || tier.salesStatus === "SOLD_OUT";
              const isTierClosed = tier.salesStatus && tier.salesStatus !== "OPEN";
              const hasSavings = tier.effectivePrice < tier.price;
              const promoBadge = tier.activeOffer
                ? `${tier.activeOffer.badge} · Save ₹${tier.activeOffer.savings}`
                : tier.earlyBird?.isActive
                ? `⚡ Early Bird · Save ₹${tier.earlyBird.discountAmount}`
                : null;
              return (
                <div
                  key={tier.id}
                  className="bg-white border border-border-subtle hover:border-accent-primary/60 rounded-card p-5 flex flex-col justify-between gap-4 shadow-subtle"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-base font-bold text-content-primary">{tier.name}</h4>
                        {promoBadge && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase">
                            {promoBadge}
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        {hasSavings && (
                          <span className="line-through text-xs text-content-muted block">
                            ₹{tier.price}
                          </span>
                        )}
                        <span className="text-xl font-black font-display text-content-primary">
                          {isFree ? "Free" : `₹${tier.effectivePrice}`}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-content-secondary mt-2 leading-relaxed">
                      {tier.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-border-subtle flex items-center justify-between">
                    <span className="text-[11px] text-content-muted font-medium">
                      {isSoldOut
                        ? "Sold Out"
                        : tier.salesStatus === "UPCOMING" && tier.salesStartAt
                        ? `Opens ${new Date(tier.salesStartAt).toLocaleDateString()}`
                        : tier.salesStatus === "ENDED"
                        ? "Window Closed"
                        : `${tier.remaining} of ${tier.capacity} left`}
                    </span>
                    {event.isSalesActive && !isSoldOut && !isTierClosed ? (
                      <Link
                        href={`/booking?event=${encodeURIComponent(event.slug)}&passType=${encodeURIComponent(tier.id)}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-accent-primary hover:bg-accent-primary-hover text-[#16191F] text-xs font-bold transition-colors"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        <span>{isFree ? "Claim Free Pass" : "Book Pass"}</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    ) : (
                      <span className="px-3 py-1.5 rounded-button bg-bg-elevated text-xs font-semibold text-content-muted">
                        Unavailable
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Event Tracks */}
        {event.tracks && event.tracks.length > 0 && (
          <section className="mb-10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-content-secondary mb-3">
              Event Tracks ({event.tracks.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {event.tracks.map((tr, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-border-subtle rounded-card p-4 shadow-subtle"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    {tr.badge ? (
                      <span className="inline-block px-2 py-0.5 rounded-full bg-accent-primary-soft text-[#B45309] text-[10px] font-bold uppercase">
                        {tr.badge}
                      </span>
                    ) : <span />}
                    {tr.price !== undefined && tr.price !== null && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black">
                        {Number(tr.price) === 0 ? "Free" : `₹${Number(tr.price)}`}
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-content-primary">{tr.name}</h4>
                  {tr.description && (
                    <p className="text-xs text-content-secondary mt-1">{tr.description}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Included With Pass */}
        {event.inclusions.length > 0 && (
          <section className="mb-10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-content-secondary mb-3">
              What&apos;s Included
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {event.inclusions.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-border-subtle rounded-card p-3.5 flex flex-col items-center text-center shadow-subtle"
                >
                  {getInclusionIcon(item)}
                  <span className="text-xs font-bold text-content-primary">{item.title}</span>
                  {item.subtitle && (
                    <span className="text-[10px] text-content-muted mt-0.5">{item.subtitle}</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Event Schedule */}
        {event.schedule.length > 0 && (
          <section className="mb-10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-content-secondary mb-4">
              Session Schedule
            </h3>
            <div className="space-y-3 pl-3 border-l-2 border-accent-primary/50">
              {event.schedule.map((item, idx) => (
                <div
                  key={idx}
                  className="relative bg-white border border-border-subtle rounded-card p-4 shadow-subtle"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-[#B45309]">{item.time}</span>
                    {item.awsService && (
                      <span className="text-[11px] font-semibold text-accent-secondary">
                        {item.awsService}
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-content-primary mt-1">{item.title}</h4>
                  <p className="text-xs text-content-secondary mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Event FAQs */}
        {event.faqs.length > 0 && (
          <section className="mb-10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-content-secondary mb-4">
              Frequently Asked Questions
            </h3>
            <FaqAccordion faqs={event.faqs} />
          </section>
        )}

        <div className="max-w-md mx-auto">
          {event.isSalesActive ? (
            <Button
              href={`/booking?event=${encodeURIComponent(event.slug)}`}
              size="lg"
              pill={false}
              withArrow={true}
              className="w-full"
            >
              Register for {event.title}
            </Button>
          ) : (
            <Button disabled={true} size="lg" pill={false} className="w-full opacity-60">
              Registrations Closed
            </Button>
          )}
        </div>
      </main>

      <Footer config={{ ...globalConfig, eventName: event.title, venueName: event.venueName, eventDate: event.eventDate }} />
    </div>
  );
}
