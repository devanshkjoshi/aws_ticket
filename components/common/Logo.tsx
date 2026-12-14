import React from "react";
import Image from "next/image";
import Link from "next/link";

interface LogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  showWordmark?: boolean;
  className?: string;
  href?: string;
  variant?: "light" | "dark";
}

export const Logo: React.FC<LogoProps> = ({
  size = "md",
  showWordmark = true,
  className = "",
  href = "/",
  variant = "light",
}) => {
  const dimensions = {
    sm: { width: 34, height: 34, text: "text-sm font-bold" },
    md: { width: 42, height: 42, text: "text-base font-bold" },
    lg: { width: 64, height: 64, text: "text-xl font-extrabold" },
    xl: { width: 110, height: 110, text: "text-2xl font-black" },
  }[size];

  const titleColor = variant === "dark" ? "text-white" : "text-content-primary";

  const content = (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="relative flex-shrink-0 flex items-center justify-center rounded-full overflow-hidden border border-border-default bg-black">
        <Image
          src="/assets/aws-sbg-logo.png"
          alt="AWS Student Builder Group"
          width={dimensions.width}
          height={dimensions.height}
          priority
          className="object-cover"
        />
      </div>

      {showWordmark && (
        <div className="flex flex-col text-left">
          <span
            className={`tracking-tight font-display ${titleColor} ${dimensions.text} leading-tight`}
          >
            AWS Student Builder Group
          </span>
          <span className="text-[11px] font-semibold text-accent-secondary leading-tight">
            LJIET Chapter
          </span>
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="hover:opacity-95 transition-opacity">
        {content}
      </Link>
    );
  }

  return content;
};
