import React from "react";
import { Mail, MessageSquare } from "lucide-react";
import { InstagramIcon } from "@/components/common/SocialIcons";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";
import { getEventConfig } from "@/lib/event-config";

export const revalidate = 120;

export default async function ContactPage() {
  const config = await getEventConfig();

  const instaHandle = config.contactInstagram?.replace(/^@/, "") || "aws_community_builders";
  const instaUrl = `https://instagram.com/${instaHandle}`;

  const contactMethods = [
    {
      title: "Email AWS Event Team",
      value: config.contactEmail,
      href: `mailto:${config.contactEmail}`,
      icon: Mail,
      accent: "text-accent-primary",
    },
    {
      title: "DM AWS Community",
      value: config.contactInstagram.startsWith("@") ? config.contactInstagram : `@${config.contactInstagram}`,
      href: instaUrl,
      icon: InstagramIcon,
      accent: "text-accent-secondary",
    },
  ];

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-md mx-auto px-4 py-8 sm:py-12 w-full flex flex-col items-center">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent-primary-soft text-accent-primary text-[11px] font-bold uppercase tracking-wider mb-2">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>AWS Organizer Support</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black font-display text-content-primary">
            Get in Touch
          </h1>
          <p className="text-xs text-content-secondary mt-1">
            Questions about AWS sessions, workshops, or passes? Reach out anytime!
          </p>
        </div>

        <div className="w-full space-y-3 mb-8">
          {contactMethods.map((method) => {
            const Icon = method.icon;
            return (
              <a
                key={method.title}
                href={method.href}
                target={method.href.startsWith("http") ? "_blank" : undefined}
                rel="noreferrer"
                className="w-full bg-bg-surface border border-border-default hover:border-accent-primary hover:bg-bg-elevated transition-all rounded-card p-4 flex items-center gap-4 group"
              >
                <div className={`p-3 rounded-input bg-bg-elevated ${method.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <span className="text-[11px] font-semibold text-content-muted block">
                    {method.title}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-content-primary group-hover:text-accent-primary transition-colors">
                    {method.value}
                  </span>
                </div>
              </a>
            );
          })}
        </div>

        <div className="w-full mb-12">
          <Button
            href={`mailto:${config.contactEmail}?subject=Question%20about%20${encodeURIComponent(config.eventName)}`}
            size="lg"
            pill={true}
            withArrow={true}
            className="w-full text-base font-extrabold"
          >
            Send a Message
          </Button>
        </div>

        <div className="text-center mt-auto pt-6 border-t border-border-subtle w-full">
          <p className="text-sm sm:text-base font-display font-bold italic text-transparent bg-clip-text bg-gradient-to-r from-accent-primary via-amber-300 to-accent-secondary">
            {config.tagline}
          </p>
          <p className="text-[10px] tracking-widest text-content-muted uppercase mt-1">
            {config.eventName} · {config.edition}
          </p>
        </div>
      </main>

      <Footer config={config} hideVenue={true} />
    </div>
  );
}
