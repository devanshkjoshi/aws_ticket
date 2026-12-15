/**
 * AWS STUDENT BUILDER GROUP (LJIET Chapter) — Design Tokens
 */

export const DESIGN_TOKENS = {
  colors: {
    bg: {
      primary: "#FFFFFF",
      secondary: "#F8FAFC",
      surface: "#FFFFFF",
      elevated: "#F1F5F9",
      soft: "#E2E8F0",
    },
    accent: {
      primary: "#FF9900",
      primaryHover: "#EC8C00",
      primarySoft: "#FFF4E5",
      secondary: "#0972D3",
      secondaryHover: "#065EA8",
      secondarySoft: "#EFF6FF",
      blue: "#0284C7",
      blueHover: "#0369A1",
      blueSoft: "#E0F2FE",
    },
    text: {
      primary: "#16191F",
      secondary: "#475569",
      muted: "#64748B",
      disabled: "#94A3B8",
    },
    border: {
      subtle: "#E2E8F0",
      default: "#CBD5E1",
      strong: "rgba(255, 153, 0, 0.45)",
    },
    semantic: {
      success: "#16A34A",
      successSoft: "#DCFCE7",
      warning: "#D97706",
      warningSoft: "#FEF3C7",
      danger: "#DC2626",
      dangerSoft: "#FEE2E2",
    },
  },
  gradients: {
    primary: "linear-gradient(135deg, #FF9900 0%, #FFB84D 100%)",
    primaryHover: "linear-gradient(135deg, #EC8C00 0%, #FF9900 100%)",
    heroGlow: "radial-gradient(circle at 50% 20%, rgba(255, 153, 0, 0.14) 0%, transparent 55%)",
    darkSection: "linear-gradient(180deg, #161E2D 0%, #0F172A 100%)",
  },
  radii: {
    button: 10,
    input: 10,
    card: 16,
    cardLg: 20,
    pill: 999,
  },
  event: {
    name: "AWS STUDENT BUILDER GROUP",
    edition: "CloudCraft – AWS Hands-On Workshop",
    tagline: "BUILD, DEPLOY & SCALE ON AWS · HANDS-ON EDITION · RUN BY STUDENTS",
    eyebrow: "LJIET CHAPTER · AHMEDABAD",
    subline: "EC2 · S3 · IAM · AWS LAMBDA · HANDS-ON WORKSHOP",
    defaultDate: "20 December 2026",
    defaultTime: "10:00 AM – 12:30 PM",
    defaultVenue: "Architecture Auditorium, LJ University",
    officialLogoPath: "/assets/aws-sbg-logo.png",
    defaultPriceInr: 99,
    maxCapacity: 120,
  },
} as const;
