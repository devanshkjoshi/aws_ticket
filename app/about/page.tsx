import React from "react";
import {
  Cloud,
  Cpu,
  Terminal,
  ShieldCheck,
  Users,
  Trophy,
} from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";
import { getEventConfig } from "@/lib/event-config";

export const revalidate = 120;

export default async function AboutPage() {
  const config = await getEventConfig();

  const highlightsPrimary = [
    {
      title: "GenAI on Amazon Bedrock",
      desc: "Build RAG pipelines, foundation model apps, and agentic workflows on AWS.",
      icon: Cpu,
      accent: "text-accent-primary",
    },
    {
      title: "Serverless & Lambda",
      desc: "Design event-driven cloud APIs with AWS Lambda, EventBridge & DynamoDB.",
      icon: Terminal,
      accent: "text-accent-secondary",
    },
    {
      title: "Containers & EKS",
      desc: "Scale microservices seamlessly using Amazon EKS, AWS Fargate & CodePipeline.",
      icon: Cloud,
      accent: "text-accent-blue",
    },
    {
      title: "AWS Security & IAM",
      desc: "Implement Zero-Trust guardrails with IAM Identity Center, KMS & GuardDuty.",
      icon: ShieldCheck,
      accent: "text-semantic-success",
    },
  ];

  const highlightsSecondary = [
    {
      title: "AWS GameDay & Jam",
      desc: "Compete in live team AWS sandbox troubleshooting challenges and win swag.",
      icon: Trophy,
      accent: "text-accent-primary",
    },
    {
      title: "AWS Builder Network",
      desc: "Connect with AWS Heroes, Community Builders, Solutions Architects & peers.",
      icon: Users,
      accent: "text-accent-secondary",
    },
  ];

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 py-8 sm:py-12 w-full">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-[11px] font-bold tracking-widest text-accent-primary uppercase block mb-2">
            BUILT FOR CLOUD BUILDERS
          </span>
          <h1 className="text-2xl sm:text-4xl font-black font-display text-content-primary uppercase leading-tight">
            WHY ATTEND <span className="text-aws-gradient">{config.eventName}</span>?
          </h1>
          <p className="mt-4 text-xs sm:text-sm text-content-secondary leading-relaxed">
            {config.eventName} brings together AWS practitioners, cloud architects, and student builders for a full day of deep-dive AWS talks, hands-on workshops, and live cloud challenges.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 max-w-xl mx-auto">
          {highlightsPrimary.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-bg-surface border border-border-default rounded-card p-4 sm:p-5 flex flex-col items-start hover:border-accent-primary/40 transition-all"
              >
                <div className={`p-2.5 rounded-input bg-bg-elevated ${item.accent} mb-3`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="text-sm sm:text-base font-bold text-content-primary mb-1">
                  {item.title}
                </h2>
                <p className="text-[11px] sm:text-xs text-content-muted leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 max-w-xl mx-auto mt-3 sm:mt-4">
          {highlightsSecondary.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-bg-surface border border-border-default rounded-card p-4 sm:p-5 flex flex-col items-start hover:border-accent-primary/40 transition-all"
              >
                <div className={`p-2.5 rounded-input bg-bg-elevated ${item.accent} mb-3`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="text-sm sm:text-base font-bold text-content-primary mb-1">
                  {item.title}
                </h2>
                <p className="text-[11px] sm:text-xs text-content-muted leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-8 max-w-xl mx-auto bg-white border border-border-subtle rounded-card p-6 text-center relative overflow-hidden shadow-subtle">
          <div className="absolute top-2 left-4 text-3xl font-serif text-accent-primary/30">“</div>
          <p className="text-lg sm:text-xl font-bold italic font-display text-content-primary">
            Learn AWS. Build Cloud-Native. Ship Faster.
          </p>
          <p className="text-[11px] tracking-wider text-content-muted uppercase mt-2">
            {config.eventName} · {config.formattedDate.dateFull}
          </p>
        </div>

        <div className="mt-8 text-center flex flex-wrap justify-center gap-3">
          <Button href="/event-details" variant="secondary" size="md" pill={true}>
            View AWS Events
          </Button>
          <Button href="/booking" size="md" pill={true} withArrow={true}>
            Get Your AWS Pass
          </Button>
        </div>
      </main>

      <Footer config={config} />
    </div>
  );
}
