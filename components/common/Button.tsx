"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "danger";
  size?: "sm" | "md" | "lg";
  pill?: boolean;
  href?: string;
  loading?: boolean;
  withArrow?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = "primary",
  size = "md",
  pill = true,
  href,
  loading = false,
  withArrow = false,
  icon,
  className = "",
  disabled,
  ...props
}) => {
  const sizeClasses = {
    sm: "px-4 py-2 text-xs font-semibold min-h-[38px]",
    md: "px-6 py-3 text-sm font-semibold min-h-[46px]",
    lg: "px-7 py-3.5 text-base font-bold min-h-[50px]",
  }[size];

  const variantClasses = {
    primary:
      "bg-aws-gradient text-[#16191F] font-bold shadow-glow hover:bg-aws-gradient-hover active:scale-[0.98] transition-all duration-200 border-none",
    secondary:
      "bg-bg-surface text-content-primary border border-border-default hover:bg-bg-elevated hover:border-content-muted/40 transition-all duration-200 shadow-subtle",
    outline:
      "bg-transparent text-content-primary border border-border-default hover:bg-accent-primary-soft hover:border-accent-primary transition-all duration-200",
    danger:
      "bg-semantic-danger text-white hover:opacity-90 active:scale-[0.98] transition-all duration-200",
  }[variant];

  const radiusClass = pill ? "rounded-full" : "rounded-button";
  const disabledClasses = disabled || loading ? "opacity-50 cursor-not-allowed pointer-events-none" : "";

  const baseClasses = `inline-flex items-center justify-center gap-2 transition-all text-center select-none ${radiusClass} ${sizeClasses} ${variantClasses} ${disabledClasses} ${className}`;

  if (href) {
    return (
      <Link href={href} className={baseClasses}>
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        {icon && !loading && icon}
        <span>{children}</span>
        {withArrow && <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />}
      </Link>
    );
  }

  return (
    <button className={baseClasses} disabled={disabled || loading} {...props}>
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {icon && !loading && icon}
      <span>{children}</span>
      {withArrow && <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />}
    </button>
  );
};