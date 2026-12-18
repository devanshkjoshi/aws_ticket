export type EmailThemePresetId = "aws-navy-gold" | "aws-light-minimal" | "aws-cobalt" | "custom";
export type EmailStyleMode = "designed" | "normal";
export type EmailTemplateMailMode = "inherit" | EmailStyleMode;

export interface EmailThemeConfig {
  preset: EmailThemePresetId;
  mailStyle: EmailStyleMode;
  headerStyle: "banner" | "clean-top-bar";
  showHeaderLogo: boolean;
  headerLogoUrl: string;
  headerLogoHeight: number;
  outerBackgroundColor: string;
  cardBackgroundColor: string;
  cardBorderColor: string;
  headerBackgroundColor: string;
  headerTextColor: string;
  accentColor: string;
  eyebrowText: string;
  eyebrowColor: string;
  bodyTextColor: string;
  mutedTextColor: string;
  showStatusBadge: boolean;
  defaultBadgeText: string;
  showTicketBox: boolean;
  ticketBoxStyle: "dark-card" | "light-card";
  ticketBoxLabel: string;
  ticketBoxBgColor: string;
  ticketBoxTextColor: string;
  showCtaButton: boolean;
  ctaLabel: string;
  ctaBgColor: string;
  ctaTextColor: string;
  footerBgColor: string;
  footerTitle: string;
  footerSubtitle: string;
}

export const DEFAULT_EMAIL_THEME: EmailThemeConfig = {
  preset: "aws-navy-gold",
  mailStyle: "designed",
  headerStyle: "banner",
  showHeaderLogo: false,
  headerLogoUrl: "/assets/ticket-aws-sbg-logo.png",
  headerLogoHeight: 40,
  outerBackgroundColor: "#F1F5F9",
  cardBackgroundColor: "#FFFFFF",
  cardBorderColor: "#E2E8F0",
  headerBackgroundColor: "#0F172A",
  headerTextColor: "#FFFFFF",
  accentColor: "#FF9900",
  eyebrowText: "AWS STUDENT BUILDER GROUP · LJIET CHAPTER",
  eyebrowColor: "#FF9900",
  bodyTextColor: "#334155",
  mutedTextColor: "#64748B",
  showStatusBadge: true,
  defaultBadgeText: "✓ PAYMENT VERIFIED · TICKET CONFIRMED",
  showTicketBox: true,
  ticketBoxStyle: "dark-card",
  ticketBoxLabel: "DIGITAL TICKET ID",
  ticketBoxBgColor: "#0F172A",
  ticketBoxTextColor: "#FFFFFF",
  showCtaButton: true,
  ctaLabel: "View Digital QR Ticket →",
  ctaBgColor: "#FF9900",
  ctaTextColor: "#0F172A",
  footerBgColor: "#F8FAFC",
  footerTitle: "AWS Student Builder Group · LJIET Chapter",
  footerSubtitle: "Talks · AWS Certification · Hands-On Labs · Ahmedabad",
};

export const EMAIL_THEME_PRESETS: Record<
  Exclude<EmailThemePresetId, "custom">,
  { label: string; description: string; theme: EmailThemeConfig }
> = {
  "aws-navy-gold": {
    label: "AWS Navy & Gold",
    description: "Dark navy banner, AWS orange stripe, dark Ticket ID showcase & gold CTA.",
    theme: DEFAULT_EMAIL_THEME,
  },
  "aws-light-minimal": {
    label: "Light Minimal Card",
    description: "Ultra-clean white header card with top orange accent border.",
    theme: {
      ...DEFAULT_EMAIL_THEME,
      preset: "aws-light-minimal",
      headerStyle: "clean-top-bar",
      headerBackgroundColor: "#FFFFFF",
      headerTextColor: "#0F172A",
      eyebrowColor: "#B45309",
      ticketBoxStyle: "light-card",
      ticketBoxBgColor: "#F8FAFC",
      ticketBoxTextColor: "#0F172A",
      ctaBgColor: "#0972D3",
      ctaTextColor: "#FFFFFF",
    },
  },
  "aws-cobalt": {
    label: "AWS Cloud Cobalt",
    description: "Deep slate banner with crisp AWS Blue accent & primary action button.",
    theme: {
      ...DEFAULT_EMAIL_THEME,
      preset: "aws-cobalt",
      headerStyle: "banner",
      headerBackgroundColor: "#161E2D",
      headerTextColor: "#FFFFFF",
      accentColor: "#0972D3",
      eyebrowColor: "#60A5FA",
      ticketBoxStyle: "dark-card",
      ticketBoxBgColor: "#161E2D",
      ticketBoxTextColor: "#FFFFFF",
      ctaBgColor: "#0972D3",
      ctaTextColor: "#FFFFFF",
    },
  },
};

export function mergeEmailTheme(override?: Partial<EmailThemeConfig> | null): EmailThemeConfig {
  if (!override) return { ...DEFAULT_EMAIL_THEME };
  return {
    ...DEFAULT_EMAIL_THEME,
    ...override,
  };
}
