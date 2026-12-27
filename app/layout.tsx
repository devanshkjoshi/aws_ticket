import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: "AWS Student Builder Group | LJIET Chapter — AWS Events 2026",
  description:
    "Official AWS event pass platform for AWS Student Builder Group (LJIET Chapter, Ahmedabad). Talks from AWS architects, AWS certification paths, and hands-on cloud labs.",
  keywords: [
    "AWS Student Builder Group",
    "LJIET Chapter",
    "AWS Events",
    "Cloud Ignite",
    "AWS Certification",
    "Netflix N Build",
  ],
  openGraph: {
    title: "AWS Student Builder Group — LJIET Chapter",
    description: "LJIET's AWS student community. Talks, AWS certification paths, and hands-on labs.",
    images: ["/assets/aws-sbg-logo.png"],
  },
  icons: {
    icon: "/assets/aws-sbg-logo.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#FFFFFF",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before first paint to avoid a white flash */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`,
          }}
        />
      </head>
      <body className="bg-bg-primary text-content-primary antialiased min-h-screen selection:bg-accent-primary/25 selection:text-content-primary">
        {children}
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="lazyOnload"
        />
      </body>
    </html>
  );
}
