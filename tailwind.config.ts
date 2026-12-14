import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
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
          "primary-hover": "#EC8C00",
          "primary-soft": "#FFF4E5",
          secondary: "#0972D3",
          "secondary-hover": "#065EA8",
          "secondary-soft": "#EFF6FF",
          blue: "#0284C7",
          "blue-hover": "#0369A1",
          "blue-soft": "#E0F2FE",
        },
        content: {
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
          "success-soft": "#DCFCE7",
          warning: "#D97706",
          "warning-soft": "#FEF3C7",
          danger: "#DC2626",
          "danger-soft": "#FEE2E2",
        },
      },
      borderRadius: {
        input: "10px",
        button: "10px",
        card: "16px",
        "card-lg": "20px",
      },
      backgroundImage: {
        "aws-gradient": "linear-gradient(135deg, #FF9900 0%, #FFA826 100%)",
        "aws-gradient-hover": "linear-gradient(135deg, #EC8C00 0%, #FF9900 100%)",
        "hero-glow": "radial-gradient(circle at 50% 20%, rgba(255, 153, 0, 0.14) 0%, transparent 55%)",
        "dark-section": "linear-gradient(180deg, #161E2D 0%, #0F172A 100%)",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-space-grotesk)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        subtle: "0 4px 20px rgba(15, 23, 42, 0.06)",
        elevated: "0 12px 32px rgba(15, 23, 42, 0.10)",
        glow: "0 6px 22px rgba(255, 153, 0, 0.28)",
      },
    },
  },
  plugins: [],
};

export default config;
