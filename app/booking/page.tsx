import React from "react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { BookingClient } from "@/components/booking/BookingClient";
import { getEventsList, getEventConfig } from "@/lib/event-config";

export const revalidate = 120;

export default async function BookingPage() {
  const [events, config] = await Promise.all([
    getEventsList(),
    getEventConfig(),
  ]);

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <BookingClient initialEvents={events} />
      <Footer config={config} />
    </div>
  );
}
