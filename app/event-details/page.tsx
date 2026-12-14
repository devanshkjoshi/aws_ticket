import React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { MultiEventCatalog } from "@/components/events/MultiEventCatalog";
import { getEventConfig, getEventsList } from "@/lib/event-config";

export const revalidate = 120;

export default async function EventDetailsPage() {
  const [config, events] = await Promise.all([
    getEventConfig(),
    getEventsList(),
  ]);

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 w-full">
        <div className="flex items-center gap-2 mb-6">
          <Link
            href="/"
            className="p-2 -ml-2 rounded-full text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <span className="text-xs font-semibold text-accent-secondary block">
              AWS Student Builder Group · LJIET Chapter
            </span>
            <h1 className="text-2xl sm:text-3xl font-black font-display text-content-primary">
              All Upcoming AWS Events
            </h1>
          </div>
        </div>

        <MultiEventCatalog events={events} />
      </main>

      <Footer config={config} />
    </div>
  );
}
