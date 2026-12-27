import React from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Mail,
  ArrowRight,
  Users,
} from "lucide-react";
import { InstagramIcon } from "@/components/common/SocialIcons";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Countdown } from "@/components/common/Countdown";
import { Button } from "@/components/common/Button";
import { MultiEventCatalog } from "@/components/events/MultiEventCatalog";
import { getEventConfig, getEventsList } from "@/lib/event-config";

export const revalidate = 120;

export default async function HomePage() {
  const [config, events] = await Promise.all([
    getEventConfig(),
    getEventsList(),
  ]);

  const featuredEvent = events.find((e) => e.isFeatured) || events[0];
  const instaHandle = config.contactInstagram?.replace(/^@/, "") || "aws_sbg_ljiet";
  const instaUrl = `https://instagram.com/${instaHandle}`;

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between relative overflow-hidden pb-20 sm:pb-0">
      <Navbar />

      <main className="flex-1 w-full">
        {/* ============================================================= */}
        {/* 1. HERO (Template A - Clarity)                                */}
        {/* ============================================================= */}
        <section className="border-b border-border-subtle bg-bg-primary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
            <div className="space-y-6">
              <span className="text-sm font-semibold text-[#B45309]">AWS Student Builder Group · LJIET Chapter</span>
              <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.08] text-content-primary">
                Learn AWS by building it.
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-content-secondary max-w-xl">
                LJIET&apos;s AWS student community. Explore upcoming AWS keynotes, hands-on workshops, certification study jams, and GameDay challenges — all in one place.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  href={featuredEvent ? `/booking?event=${encodeURIComponent(featuredEvent.slug)}` : "/booking"}
                  size="lg"
                  pill={false}
                  withArrow={true}
                >
                  Register now
                </Button>
                <Button href="#events-catalog" size="lg" pill={false} variant="secondary">
                  Browse all {events.length} events
                </Button>
                <Link href="/rules" className="px-2 py-3 text-sm font-semibold text-accent-secondary hover:underline">
                  Event Rules
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-4">
                {[
                  { value: "700+", label: "Community Members" },
                  { value: "100+", label: "Student Builders" },
                  { value: String(events.length), label: "Live AWS Events" },
                  {
                    value: featuredEvent?.formattedDate.dayMonth || config.formattedDate.dayMonth,
                    label: `Next Event · ${featuredEvent?.venueLocation || config.venueLocation}`,
                  },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="text-2xl font-extrabold text-content-primary">{item.value}</div>
                    <div className="text-xs text-content-muted mt-0.5">{item.label}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-card-lg border border-border-subtle bg-bg-secondary p-6 sm:p-8 space-y-5">
              <span className="text-sm font-semibold text-[#B45309] block">
                Next event{featuredEvent ? ` · ${featuredEvent.formattedDate.short}` : ""}
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-content-primary leading-tight">
                {featuredEvent?.title || config.eventName}
              </h2>
              {featuredEvent && (
                <p className="text-sm text-content-secondary">
                  {featuredEvent.venueLocation} ·{" "}
                  {featuredEvent.lowestPrice === 0 ? "Free RSVP" : `From ₹${featuredEvent.lowestPrice}`}
                </p>
              )}
              <Countdown targetDate={featuredEvent?.countdownTarget || config.countdownTarget} />
              <Button
                href={featuredEvent ? `/booking?event=${encodeURIComponent(featuredEvent.slug)}` : "/booking"}
                size="lg"
                pill={false}
                className="w-full"
              >
                Reserve my seat
              </Button>
              <div className="flex items-center gap-2 text-xs text-content-muted">
                <ShieldCheck className="w-4 h-4 text-semantic-success" />
                <span>Instant QR Pass · Multi-Event Registration · Official LJIET AWS Chapter</span>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================= */}
        {/* 2. MULTI-EVENT MARKETPLACE CATALOG                            */}
        {/* ============================================================= */}
        <section id="events-catalog" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div className="text-left">
              <span className="text-xs font-semibold text-accent-secondary block mb-1">
                Upcoming AWS Events
              </span>
              <h2 className="text-2xl sm:text-3xl font-black font-display text-content-primary tracking-tight">
                Browse &amp; Book AWS Events
              </h2>
              <p className="text-xs sm:text-sm text-content-secondary mt-1">
                Pick any AWS workshop, summit, or certification jam below to view schedules, tiers, and book your pass.
              </p>
            </div>

            <Link
              href="/event-details"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-secondary hover:underline whitespace-nowrap"
            >
              <span>All Events View</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <MultiEventCatalog events={events} />

          {/* Quick Logistics Chips for Next Event */}
          {featuredEvent && (
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-border-subtle rounded-card p-4 flex items-center gap-3.5 shadow-subtle">
                <div className="p-2.5 rounded-input bg-accent-primary-soft text-[#B45309]">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-content-muted uppercase block">Next Event Date</span>
                  <span className="text-sm font-bold text-content-primary">{featuredEvent.formattedDate.full}</span>
                </div>
              </div>

              <div className="bg-white border border-border-subtle rounded-card p-4 flex items-center gap-3.5 shadow-subtle">
                <div className="p-2.5 rounded-input bg-accent-secondary-soft text-accent-secondary">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-content-muted uppercase block">Venue</span>
                  <span className="text-sm font-bold text-content-primary">
                    {featuredEvent.venueName}, {featuredEvent.venueLocation}
                  </span>
                </div>
              </div>

              <div className="bg-white border border-border-subtle rounded-card p-4 flex items-center gap-3.5 shadow-subtle">
                <div className="p-2.5 rounded-input bg-bg-elevated text-content-primary">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-content-muted uppercase block">Check-In</span>
                  <span className="text-sm font-bold text-content-primary">{featuredEvent.eventTime}</span>
                </div>
              </div>
            </div>
          )}

          {/* Community Bottom Banner */}
          <div className="mt-10 bg-white border border-border-subtle rounded-card-lg p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-subtle">
            <div className="text-left space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-secondary">
                <Users className="w-4 h-4" />
                <span>LJIET Student Builder Community</span>
              </div>
              <h3 className="text-lg sm:text-xl font-black font-display text-content-primary">
                Register for one or more AWS events with instant QR passes
              </h3>
              <p className="text-xs sm:text-sm text-content-secondary">
                Every event registration generates a dedicated PDF ticket &amp; single-use QR pass emailed straight to you.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-content-muted font-medium">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-semantic-success" /> 100% AWS Events
                </span>
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-semantic-success" /> Free RSVP &amp; Paid Tiers
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <Button href="/booking" size="md" pill={false} withArrow={true} className="w-full sm:w-auto">
                Register Now
              </Button>

              <a
                href={instaUrl}
                target="_blank"
                rel="noreferrer"
                className="p-3 rounded-input bg-bg-elevated border border-border-subtle text-content-secondary hover:text-content-primary transition-colors"
                aria-label="Instagram"
              >
                <InstagramIcon className="w-4 h-4" />
              </a>
              <a
                href={`mailto:${config.contactEmail}`}
                className="p-3 rounded-input bg-bg-elevated border border-border-subtle text-content-secondary hover:text-content-primary transition-colors"
                aria-label="Email"
              >
                <Mail className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Sticky Bottom CTA for Mobile */}
      <div className="sm:hidden fixed bottom-3 left-4 right-4 z-30">
        <Button
          href="/booking"
          size="md"
          pill={true}
          withArrow={true}
          className="w-full shadow-glow"
        >
          <span>Browse &amp; Book AWS Events</span>
        </Button>
      </div>

      <Footer config={config} />
    </div>
  );
}
