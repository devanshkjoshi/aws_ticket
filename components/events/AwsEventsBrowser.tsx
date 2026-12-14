"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Terminal, ArrowRight, Clock } from "lucide-react";
import type { ScheduleItem } from "@/lib/event-config";

interface AwsEventsBrowserProps {
  events: ScheduleItem[];
}

export const AwsEventsBrowser: React.FC<AwsEventsBrowserProps> = ({ events }) => {
  const [selectedTrack, setSelectedTrack] = useState<string>("ALL");

  const tracks = useMemo(() => {
    const counts = new Map<string, number>();
    events.forEach((ev) => {
      const t = ev.track || "AWS Session";
      counts.set(t, (counts.get(t) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (selectedTrack === "ALL") return events;
    return events.filter((ev) => (ev.track || "AWS Session") === selectedTrack);
  }, [events, selectedTrack]);

  return (
    <div className="w-full">
      {/* Filter Pills matching LJIET AWS SBG screenshot */}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <button
          type="button"
          onClick={() => setSelectedTrack("ALL")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            selectedTrack === "ALL"
              ? "bg-[#161E2D] text-white shadow-sm"
              : "bg-white border border-border-subtle text-content-secondary hover:border-border-default hover:text-content-primary"
          }`}
        >
          <span>All AWS Events</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
              selectedTrack === "ALL" ? "bg-white/15 text-white" : "bg-bg-elevated text-content-muted"
            }`}
          >
            {events.length}
          </span>
        </button>

        {tracks.map((track) => {
          const isActive = selectedTrack === track.name;
          return (
            <button
              key={track.name}
              type="button"
              onClick={() => setSelectedTrack(track.name)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? "bg-[#161E2D] text-white shadow-sm"
                  : "bg-white border border-border-subtle text-content-secondary hover:border-border-default hover:text-content-primary"
              }`}
            >
              <span>{track.name}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive ? "bg-white/15 text-white" : "bg-bg-elevated text-content-muted"
                }`}
              >
                {track.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* AWS Events Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredEvents.map((ev, idx) => (
          <div
            key={`${ev.title}-${idx}`}
            className="bg-white border border-border-subtle hover:border-accent-primary/60 rounded-card p-5 shadow-subtle hover:shadow-elevated transition-all flex flex-col justify-between gap-3 text-left"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-content-secondary">
                  <Clock className="w-3 h-3 text-accent-primary" />
                  <span>{ev.time}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-accent-primary-soft text-[#B45309] text-[11px] font-semibold">
                  {ev.track || "AWS Event"}
                </span>
              </div>

              <h3 className="text-base font-bold text-content-primary leading-snug">
                {ev.title}
              </h3>
              <p className="text-xs text-content-secondary mt-1.5 leading-relaxed">
                {ev.desc}
              </p>
            </div>

            <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-accent-secondary">
                <Terminal className="w-3.5 h-3.5" />
                <span>{ev.awsService || "AWS Cloud"}</span>
              </span>
              <Link
                href="/booking"
                className="inline-flex items-center gap-1 font-bold text-content-primary hover:text-accent-primary transition-colors"
              >
                <span>Get Pass</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
