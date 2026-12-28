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
          primary: "var(--c-bg-primary)",
          secondary: "var(--c-bg-secondary)",
          surface: "var(--c-bg-surface)",
          elevated: "var(--c-bg-elevated)",
          soft: "var(--c-bg-soft)",
        },
        accent: {
          primary: "#FF9900",
          "primary-hover": "#EC8C00",
          "primary-soft": "var(--c-accent-soft)",
          secondary: "var(--c-accent-secondary)",
          "secondary-hover": "var(--c-accent-secondary-hover)",
          "secondary-soft": "var(--c-accent-secondary-soft)",
          blue: "#0284C7",
          "blue-hover": "#0369A1",
          "blue-soft": "var(--c-accent-blue-soft)",
        },
        content: {
          primary: "var(--c-ink)",
          secondary: "var(--c-ink-2)",
          muted: "var(--c-ink-3)",
          disabled: "var(--c-ink-4)",
        },
        border: {
          subtle: "var(--c-line)",
          default: "var(--c-line-2)",
          strong: "rgba(255, 153, 0, 0.45)",
        },
        semantic: {
          success: "#16A34A",
          "success-soft": "var(--c-success-soft)",
          warning: "#D97706",
          "warning-soft": "var(--c-warning-soft)",
          danger: "#DC2626",
          "danger-soft": "var(--c-danger-soft)",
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
