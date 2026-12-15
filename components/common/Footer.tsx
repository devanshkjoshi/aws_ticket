"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Shield, Mail } from "lucide-react";
import { InstagramIcon } from "./SocialIcons";
import { Logo } from "./Logo";

interface FooterProps {
  config?: {
    eventName?: string;
    tagline?: string;
    venueName?: string;
    eventDate?: string;
    contactInstagram?: string;
    contactEmail?: string;
    formattedDate?: {
      full?: string;
      short?: string;
    };
  };
  hideVenue?: boolean;
}

function formatDisplayDate(dateStr?: string): string {
  if (!dateStr) return "20 December 2026";
  try {
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const date = new Date(year, month, day, 12, 0, 0);
      const monthsFull = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
      ];
      return `${day} ${monthsFull[date.getMonth()]} ${year}`;
    }
  } catch {
    // fallback
  }
  return "20 December 2026";
}

export const Footer: React.FC<FooterProps> = ({ config: initialConfig, hideVenue = false }) => {
  const [data, setData] = useState({
    eventName: initialConfig?.eventName || "AWS STUDENT BUILDER GROUP",
    tagline: initialConfig?.tagline || "TALKS · AWS CERTIFICATION · HANDS-ON LABS · RUN BY STUDENTS",
    venueName: initialConfig?.venueName || "LJIET Auditorium",
    eventDate: initialConfig?.eventDate || "2026-12-20",
    contactInstagram: initialConfig?.contactInstagram || "@aws_sbg_ljiet",
    contactEmail: initialConfig?.contactEmail || "aws.sbg.ljiet@gmail.com",
  });

  useEffect(() => {
    if (initialConfig) {
      setData({
        eventName: initialConfig.eventName || "AWS STUDENT BUILDER GROUP",
        tagline: initialConfig.tagline || "TALKS · AWS CERTIFICATION · HANDS-ON LABS · RUN BY STUDENTS",
        venueName: initialConfig.venueName || "LJIET Auditorium",
        eventDate: initialConfig.eventDate || "2026-12-20",
        contactInstagram: initialConfig.contactInstagram || "@aws_sbg_ljiet",
        contactEmail: initialConfig.contactEmail || "aws.sbg.ljiet@gmail.com",
      });
      return;
    }

    fetch("/api/event/config")
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.config) {
          setData({
            eventName: res.config.eventName || "AWS STUDENT BUILDER GROUP",
            tagline: res.config.tagline || "TALKS · AWS CERTIFICATION · HANDS-ON LABS · RUN BY STUDENTS",
            venueName: res.config.venueName || "LJIET Auditorium",
            eventDate: res.config.eventDate || "2026-12-20",
            contactInstagram: res.config.contactInstagram || "@aws_sbg_ljiet",
            contactEmail: res.config.contactEmail || "aws.sbg.ljiet@gmail.com",
          });
        }
      })
      .catch(() => {});
  }, [initialConfig]);

  const instaHandle = data.contactInstagram?.replace(/^@/, "");
  const instaUrl = instaHandle ? `https://instagram.com/${instaHandle}` : "https://instagram.com";
  const formattedDate = formatDisplayDate(data.eventDate);

  return (
    <footer className="w-full bg-bg-secondary border-t border-border-subtle pt-12 pb-16 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto flex flex-col items-center text-center">
        <Logo size="md" showWordmark={true} />

        <p className="mt-4 text-xs md:text-sm tracking-widest text-content-muted uppercase max-w-md">
          {data.tagline}
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-6 text-sm text-content-secondary font-medium">
          <Link href="/" className="hover:text-content-primary transition-colors">
            Home
          </Link>
          <Link href="/event-details" className="hover:text-content-primary transition-colors">
            Events
          </Link>
          <Link href="/about" className="hover:text-content-primary transition-colors">
            About
          </Link>
          <Link href="/booking" className="hover:text-content-primary transition-colors">
            Get Pass
          </Link>
          <Link href="/faq" className="hover:text-content-primary transition-colors">
            FAQ
          </Link>
          <Link href="/contact" className="hover:text-content-primary transition-colors">
            Contact
          </Link>
          <Link href="/admin" className="hover:text-content-primary transition-colors flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-accent-primary" />
            <span>Admin</span>
          </Link>
        </div>

        <div className="mt-8 flex items-center gap-4 text-content-muted">
          <a
            href={instaUrl}
            target="_blank"
            rel="noreferrer"
            className="p-2.5 rounded-full bg-white border border-border-subtle hover:text-accent-primary hover:border-accent-primary transition-colors shadow-subtle"
            aria-label="Instagram"
          >
            <InstagramIcon className="w-4 h-4" />
          </a>
          <a
            href={`mailto:${data.contactEmail || "aws.sbg.ljiet@gmail.com"}`}
            className="p-2.5 rounded-full bg-white border border-border-subtle hover:text-accent-secondary hover:border-accent-secondary transition-colors shadow-subtle"
            aria-label="Email Us"
          >
            <Mail className="w-4 h-4" />
          </a>
        </div>

        <div className="mt-8 flex flex-wrap justify-center items-center gap-x-4 gap-y-2 text-xs text-content-muted">
          <Link href="/rules" className="hover:text-content-primary transition-colors text-accent-secondary font-semibold">
            AWS Event Rules
          </Link>
          <span className="text-border-default">·</span>
          <Link href="/terms-and-conditions" className="hover:text-content-primary transition-colors">
            Terms & Conditions
          </Link>
          <span className="text-border-default">·</span>
          <Link href="/privacy-policy" className="hover:text-content-primary transition-colors">
            Privacy Policy
          </Link>
          <span className="text-border-default">·</span>
          <Link href="/cancellation-and-refund" className="hover:text-content-primary transition-colors">
            Cancellation & Refund
          </Link>
          <span className="text-border-default">·</span>
          <Link href="/shipping-and-delivery" className="hover:text-content-primary transition-colors">
            Shipping & Delivery
          </Link>
        </div>

        <div className="mt-8 w-full max-w-xl h-px bg-border-subtle" />

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between w-full max-w-xl text-xs text-content-muted gap-2">
          <span>{data.eventName} · LJIET Chapter © {new Date().getFullYear()}</span>
          <span className="font-medium text-content-secondary">
            {hideVenue ? formattedDate : `${formattedDate} · ${data.venueName}`}
          </span>
        </div>

        <p className="mt-3 text-[11px] text-content-muted">
          Developed by <strong className="font-semibold text-content-secondary">Technical Team AWS SBG LJ</strong>
        </p>
      </div>
    </footer>
  );
};
